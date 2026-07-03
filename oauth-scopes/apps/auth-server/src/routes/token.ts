import type { FastifyInstance, FastifyReply } from "fastify";
import { v7 as uuidv7 } from "uuid";
import { TokenRequestSchema, type OAuthError } from "@oauth-scopes/shared-schemas";
import { signAccessToken, verifyPkceS256 } from "@oauth-scopes/crypto-utils";
import { config } from "../config.js";
import { getClient } from "../clients.js";
import { consumeAuthCode } from "../store/codes.js";
import { issueRefreshToken, rotateRefreshToken } from "../store/refresh.js";
import { getSigningKey } from "../signing.js";
import { writeAudit } from "../store/audit.js";

export async function tokenRoutes(app: FastifyInstance): Promise<void> {
  app.post("/token", async (req, reply) => {
    const parsed = TokenRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return oauthError(reply, 400, { error: "invalid_request", error_description: parsed.error.message });
    }
    const body = parsed.data;
    const client = getClient(body.client_id);
    if (!client) return oauthError(reply, 401, { error: "invalid_client" });

    if (body.grant_type === "authorization_code") {
      const row = consumeAuthCode(body.code);
      if (!row) return oauthError(reply, 400, { error: "invalid_grant", error_description: "code invalid or used" });
      if (row.client_id !== client.client_id) {
        return oauthError(reply, 400, { error: "invalid_grant", error_description: "client mismatch" });
      }
      if (row.redirect_uri !== body.redirect_uri) {
        return oauthError(reply, 400, { error: "invalid_grant", error_description: "redirect_uri mismatch" });
      }
      if (!verifyPkceS256(body.code_verifier, row.code_challenge)) {
        return oauthError(reply, 400, { error: "invalid_grant", error_description: "pkce mismatch" });
      }
      const tokens = await mintTokens({
        client_id: client.client_id,
        user_id: row.user_id,
        scope: row.scope,
      });
      writeAudit({ event: "tokens_issued", subject: row.user_id, detail: client.client_id });
      return reply.send(tokens); // nosemgrep: javascript.express.security.audit.xss.direct-response-write.direct-response-write
    }

    // refresh_token
    const result = rotateRefreshToken(body.refresh_token, client.client_id);
    if (result.kind === "invalid") {
      return oauthError(reply, 400, { error: "invalid_grant", error_description: "invalid refresh token" });
    }
    if (result.kind === "reuse_detected") {
      return oauthError(reply, 400, { error: "invalid_grant", error_description: "refresh token family revoked" });
    }
    const accessToken = await signAccessTokenFor({
      client_id: client.client_id,
      user_id: result.previous.user_id,
      scope: result.previous.scope,
    });
    writeAudit({ event: "tokens_refreshed", subject: result.previous.user_id, detail: client.client_id });
    return reply.send({
      access_token: accessToken,
      token_type: "Bearer" as const,
      expires_in: config.ACCESS_TOKEN_TTL_SECONDS,
      refresh_token: result.next.token,
      scope: result.previous.scope,
    });
  });
}

async function mintTokens(args: { client_id: string; user_id: string; scope: string }) {
  const accessToken = await signAccessTokenFor(args);
  const refresh = issueRefreshToken(args);
  return {
    access_token: accessToken,
    token_type: "Bearer" as const,
    expires_in: config.ACCESS_TOKEN_TTL_SECONDS,
    refresh_token: refresh.token,
    scope: args.scope,
  };
}

async function signAccessTokenFor(args: { client_id: string; user_id: string; scope: string }) {
  const key = await getSigningKey();
  return signAccessToken({
    privateKey: key.privateKey,
    kid: key.kid,
    issuer: config.AUTH_ISSUER,
    audience: config.RESOURCE_AUDIENCE,
    subject: args.user_id,
    clientId: args.client_id,
    scope: args.scope,
    ttlSeconds: config.ACCESS_TOKEN_TTL_SECONDS,
    jti: uuidv7(),
  });
}

function oauthError(reply: FastifyReply, status: number, body: OAuthError) {
  reply.header("Cache-Control", "no-store");
  return reply.code(status).send(body);
}

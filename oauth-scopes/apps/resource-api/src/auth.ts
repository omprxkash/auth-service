import type { FastifyReply, FastifyRequest, preHandlerHookHandler } from "fastify";
import { verifyAccessToken } from "@oauth-scopes/crypto-utils";
import { AccessTokenClaimsSchema, type Scope } from "@oauth-scopes/shared-schemas";
import { config } from "./config.js";

declare module "fastify" {
  interface FastifyRequest {
    auth?: {
      sub: string;
      client_id: string;
      scopes: Scope[];
    };
  }
}

function unauthorized(reply: FastifyReply, error: string, description?: string) {
  const params = [`error="${error}"`];
  if (description) params.push(`error_description="${description}"`);
  reply.header("WWW-Authenticate", `Bearer ${params.join(", ")}`);
  return reply.code(error === "insufficient_scope" ? 403 : 401).send({ error, error_description: description });
}

/**
 * Verifies the Bearer JWT, validates issuer/audience, and parses scope.
 * Tokens MUST be sent in the Authorization header — never URL/query.
 */
export const requireAuth: preHandlerHookHandler = async (req, reply) => {
  const header = req.headers.authorization ?? "";
  if (!header.toLowerCase().startsWith("bearer ")) {
    return unauthorized(reply, "invalid_token", "missing bearer token");
  }
  const token = header.slice(7).trim();
  try {
    const payload = await verifyAccessToken({
      token,
      jwksUrl: config.RESOURCE_JWKS_URL,
      issuer: config.AUTH_ISSUER,
      audience: config.RESOURCE_EXPECTED_AUDIENCE,
    });
    const claims = AccessTokenClaimsSchema.parse({ ...payload });
    req.auth = {
      sub: claims.sub,
      client_id: claims.client_id,
      scopes: claims.scope.split(/\s+/).filter(Boolean) as Scope[],
    };
  } catch (err) {
    req.log.warn({ err: (err as Error).message }, "token verification failed");
    return unauthorized(reply, "invalid_token", "token verification failed");
  }
};

export function requireScope(scope: Scope): preHandlerHookHandler {
  return async (req, reply) => {
    if (!req.auth) return unauthorized(reply, "invalid_token", "auth not established");
    if (!req.auth.scopes.includes(scope)) {
      return unauthorized(reply, "insufficient_scope", `requires scope: ${scope}`);
    }
  };
}

import type { FastifyInstance } from "fastify";
import { getSigningKey } from "../signing.js";

export async function jwksRoutes(app: FastifyInstance): Promise<void> {
  app.get("/.well-known/jwks.json", async (_req, reply) => {
    const key = await getSigningKey();
    reply.header("Cache-Control", "public, max-age=300");
    return reply.send({ keys: [key.publicJwk] });
  });

  app.get("/.well-known/openid-configuration", async (_req, reply) => {
    const { config } = await import("../config.js");
    reply.header("Cache-Control", "public, max-age=300");
    return reply.send({
      issuer: config.AUTH_ISSUER,
      authorization_endpoint: `${config.AUTH_ISSUER}/authorize`,
      token_endpoint: `${config.AUTH_ISSUER}/token`,
      jwks_uri: `${config.AUTH_ISSUER}/.well-known/jwks.json`,
      response_types_supported: ["code"],
      grant_types_supported: ["authorization_code", "refresh_token"],
      code_challenge_methods_supported: ["S256"],
      token_endpoint_auth_methods_supported: ["none"],
      scopes_supported: ["profile:read", "notes:read", "notes:write"],
    });
  });
}

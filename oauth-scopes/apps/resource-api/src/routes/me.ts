import type { FastifyInstance } from "fastify";
import { MeResponseSchema } from "@oauth-scopes/shared-schemas";
import { requireAuth, requireScope } from "../auth.js";

export async function meRoutes(app: FastifyInstance): Promise<void> {
  app.get("/me", { preHandler: [requireAuth, requireScope("profile:read")] }, async (req) => {
    const a = req.auth!;
    return MeResponseSchema.parse({
      sub: a.sub,
      scopes: a.scopes,
      client_id: a.client_id,
    });
  });
}

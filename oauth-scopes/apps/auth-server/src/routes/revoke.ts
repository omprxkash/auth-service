import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { sha256Hex } from "@oauth-scopes/crypto-utils";
import { revokeByHash } from "../store/refresh.js";
import { getClient } from "../clients.js";
import { writeAudit } from "../store/audit.js";

const RevokeSchema = z.object({
  token: z.string().min(1),
  token_type_hint: z.literal("refresh_token").optional(),
  client_id: z.string().min(1),
});

export async function revokeRoutes(app: FastifyInstance): Promise<void> {
  app.post("/revoke", async (req, reply) => {
    const parsed = RevokeSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: "invalid_request" });
    if (!getClient(parsed.data.client_id)) return reply.code(401).send({ error: "invalid_client" });
    revokeByHash(sha256Hex(parsed.data.token), "client_revoke");
    writeAudit({ event: "refresh_revoked", subject: parsed.data.client_id });
    // RFC 7009 — always 200, even on unknown tokens.
    return reply.code(200).send();
  });
}

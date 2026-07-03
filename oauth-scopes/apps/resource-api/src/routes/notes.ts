import type { FastifyInstance } from "fastify";
import { v7 as uuidv7 } from "uuid";
import {
  CreateNoteSchema,
  UpdateNoteSchema,
  NoteSchema,
  type Note,
} from "@oauth-scopes/shared-schemas";
import { db } from "../db.js";
import { requireAuth, requireScope } from "../auth.js";

function rowToNote(row: any): Note {
  return NoteSchema.parse(row);
}

export async function notesRoutes(app: FastifyInstance): Promise<void> {
  app.get("/notes", { preHandler: [requireAuth, requireScope("notes:read")] }, async (req) => {
    const rows = db
      .prepare(`SELECT * FROM notes WHERE owner_id = ? ORDER BY updated_at DESC`)
      .all(req.auth!.sub) as unknown[];
    return rows.map(rowToNote);
  });

  app.get("/notes/:id", { preHandler: [requireAuth, requireScope("notes:read")] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const row = db.prepare(`SELECT * FROM notes WHERE id = ? AND owner_id = ?`).get(id, req.auth!.sub);
    if (!row) return reply.code(404).send({ error: "not_found" });
    return rowToNote(row);
  });

  app.post("/notes", { preHandler: [requireAuth, requireScope("notes:write")] }, async (req, reply) => {
    const parsed = CreateNoteSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: "invalid_request", detail: parsed.error.format() });
    const id = uuidv7();
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO notes (id, owner_id, title, body, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(id, req.auth!.sub, parsed.data.title, parsed.data.body, now, now);
    const row = db.prepare(`SELECT * FROM notes WHERE id = ?`).get(id);
    return reply.code(201).send(rowToNote(row));
  });

  app.patch("/notes/:id", { preHandler: [requireAuth, requireScope("notes:write")] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const parsed = UpdateNoteSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: "invalid_request" });
    const existing = db.prepare(`SELECT * FROM notes WHERE id = ? AND owner_id = ?`).get(id, req.auth!.sub);
    if (!existing) return reply.code(404).send({ error: "not_found" });
    const next = { ...(existing as any), ...parsed.data, updated_at: new Date().toISOString() };
    db.prepare(`UPDATE notes SET title = ?, body = ?, updated_at = ? WHERE id = ?`).run(
      next.title,
      next.body,
      next.updated_at,
      id,
    );
    return rowToNote(next);
  });

  app.delete("/notes/:id", { preHandler: [requireAuth, requireScope("notes:write")] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const r = db.prepare(`DELETE FROM notes WHERE id = ? AND owner_id = ?`).run(id, req.auth!.sub);
    if (r.changes === 0) return reply.code(404).send({ error: "not_found" });
    return reply.code(204).send();
  });
}

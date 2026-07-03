import { z } from "zod";

export const NoteSchema = z
  .object({
    id: z.string().uuid(),
    owner_id: z.string().min(1),
    title: z.string().min(1).max(200),
    body: z.string().max(10_000),
    created_at: z.string().datetime(),
    updated_at: z.string().datetime(),
  })
  .strict();
export type Note = z.infer<typeof NoteSchema>;

export const CreateNoteSchema = z
  .object({
    title: z.string().min(1).max(200),
    body: z.string().max(10_000).default(""),
  })
  .strict();
export type CreateNoteInput = z.infer<typeof CreateNoteSchema>;

export const UpdateNoteSchema = CreateNoteSchema.partial();
export type UpdateNoteInput = z.infer<typeof UpdateNoteSchema>;

export const MeResponseSchema = z
  .object({
    sub: z.string(),
    scopes: z.array(z.string()),
    client_id: z.string(),
  })
  .strict();
export type MeResponse = z.infer<typeof MeResponseSchema>;

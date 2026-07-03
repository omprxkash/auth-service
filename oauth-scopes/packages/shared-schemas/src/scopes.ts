import { z } from "zod";

export const SCOPES = ["profile:read", "notes:read", "notes:write"] as const;
export type Scope = (typeof SCOPES)[number];

export const ScopeSchema = z.enum(SCOPES);

export const ScopeStringSchema = z
  .string()
  .min(1)
  .transform((s, ctx) => {
    const parts = s.split(/\s+/).filter(Boolean);
    const seen = new Set<string>();
    const out: Scope[] = [];
    for (const p of parts) {
      if (seen.has(p)) continue;
      seen.add(p);
      const parsed = ScopeSchema.safeParse(p);
      if (!parsed.success) {
        ctx.addIssue({ code: "custom", message: `unknown scope: ${p}` });
        return z.NEVER;
      }
      out.push(parsed.data);
    }
    return out;
  });

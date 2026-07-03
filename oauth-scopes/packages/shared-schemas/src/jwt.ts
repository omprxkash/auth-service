import { z } from "zod";

export const AccessTokenClaimsSchema = z
  .object({
    iss: z.string().url(),
    sub: z.string().min(1),
    aud: z.string().min(1),
    scope: z.string().min(1),
    client_id: z.string().min(1),
    iat: z.number().int().positive(),
    exp: z.number().int().positive(),
    jti: z.string().min(1),
  })
  .strict();
export type AccessTokenClaims = z.infer<typeof AccessTokenClaimsSchema>;

const FORBIDDEN_CLAIMS = [
  "email",
  "password",
  "phone",
  "name",
  "given_name",
  "family_name",
  "address",
  "ssn",
  "dob",
] as const;

export function assertNoPiiClaims(claims: Record<string, unknown>): void {
  for (const k of FORBIDDEN_CLAIMS) {
    if (k in claims) {
      throw new Error(`forbidden PII claim in token payload: ${k}`);
    }
  }
}

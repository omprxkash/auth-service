import { z } from "zod";
import { ScopeStringSchema } from "./scopes.js";

export const AuthorizeQuerySchema = z.object({
  response_type: z.literal("code"),
  client_id: z.string().min(1),
  redirect_uri: z.string().url(),
  scope: ScopeStringSchema,
  state: z.string().min(8),
  code_challenge: z.string().min(43).max(128),
  code_challenge_method: z.literal("S256"),
});
export type AuthorizeQuery = z.infer<typeof AuthorizeQuerySchema>;

const BaseToken = z.object({
  client_id: z.string().min(1),
});

export const TokenAuthCodeRequestSchema = BaseToken.extend({
  grant_type: z.literal("authorization_code"),
  code: z.string().min(1),
  redirect_uri: z.string().url(),
  code_verifier: z.string().min(43).max(128),
});

export const TokenRefreshRequestSchema = BaseToken.extend({
  grant_type: z.literal("refresh_token"),
  refresh_token: z.string().min(1),
});

export const TokenRequestSchema = z.discriminatedUnion("grant_type", [
  TokenAuthCodeRequestSchema,
  TokenRefreshRequestSchema,
]);
export type TokenRequest = z.infer<typeof TokenRequestSchema>;

export const TokenResponseSchema = z.object({
  access_token: z.string(),
  token_type: z.literal("Bearer"),
  expires_in: z.number().int().positive(),
  refresh_token: z.string(),
  scope: z.string(),
});
export type TokenResponse = z.infer<typeof TokenResponseSchema>;

export const OAuthErrorSchema = z.object({
  error: z.enum([
    "invalid_request",
    "invalid_client",
    "invalid_grant",
    "unauthorized_client",
    "unsupported_grant_type",
    "invalid_scope",
    "access_denied",
    "server_error",
  ]),
  error_description: z.string().optional(),
});
export type OAuthError = z.infer<typeof OAuthErrorSchema>;

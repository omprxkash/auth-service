# Threat Model (STRIDE-lite)

Scope: three-party OAuth demo — `auth-server`, `resource-api`, `client-web`.

---

## S — Spoofing (identity)

| Threat | Mitigation | Where |
|---|---|---|
| Attacker forges auth code | Code stored as SHA-256 hash; single-use (consumed_at). | `store/codes.ts` |
| Attacker replays refresh token | Rotation + family-level revocation on reuse. | `store/refresh.ts` |
| Credential brute-force on `/authorize` | IP+username rate limiter, exponential backoff. | `middleware/loginLimiter.ts` |
| JWT from a different issuer | `iss` + `aud` validated on every request, `alg` pinned to RS256. | `crypto-utils/src/jwt.ts` |

## T — Tampering (integrity)

| Threat | Mitigation | Where |
|---|---|---|
| PKCE challenge substitution | S256 challenge stored at code issuance; verifier checked at exchange. | `store/codes.ts`, `routes/token.ts` |
| redirect_uri manipulation | Exact-match against static allowlist; no wildcards. | `clients.ts` |
| JWT payload modification | RS256 signature; resource server rejects any unsigned or differently-signed token. | `crypto-utils/src/jwt.ts` |
| IDOR: access another user's notes | All note queries filter by `owner_id = req.auth.sub` (from verified JWT). | `routes/notes.ts` |

## R — Repudiation (accountability)

| Threat | Mitigation | Where |
|---|---|---|
| Deny issuing a token | `audit_log` table records every code issue, token mint, and refresh rotation with timestamp. | `store/audit.ts` |
| Deny refresh token reuse | Reuse events written to audit log with `family_id`. | `store/refresh.ts` |

## I — Information disclosure

| Threat | Mitigation | Where |
|---|---|---|
| PII in JWT payload | `AccessTokenClaimsSchema` is `.strict()` — rejects unknown fields; `assertNoPiiClaims` CI check. | `shared-schemas/src/jwt.ts` |
| Tokens in server logs | Pino `redact` strips `Authorization` header and token fields before logging. | `server.ts` (both apps) |
| Server fingerprinting | `Server` and `X-Powered-By` headers removed via `onSend` hook. | `server.ts` (both apps) |
| Sensitive data in URL | Tokens sent via `Authorization` header only; semgrep rule blocks query-string tokens. | `semgrep.yml` |
| Key material on disk | Private key stored in `.keys/` (gitignored); separate from all source files. | `keys.ts`, `.gitignore` |

## D — Denial of service

| Threat | Mitigation | Where |
|---|---|---|
| Token endpoint flood | `@fastify/rate-limit` (20 req/min on `/token`) with `Retry-After` header. | `apps/auth-server/src/server.ts` |
| General API flood | `@fastify/rate-limit` (300 req/min) on resource API. | `apps/resource-api/src/server.ts` |

## E — Elevation of privilege

| Threat | Mitigation | Where |
|---|---|---|
| Scope escalation via token exchange | Scopes at issuance come from the per-client `allowed_scopes` allowlist, not the request alone. | `clients.ts`, `routes/token.ts` |
| Read-only client writing notes | `requireScope("notes:write")` guard on all write routes; returns 403 + `WWW-Authenticate: Bearer error="insufficient_scope"`. | `resource-api/src/auth.ts` |
| Implicit grant (token in URL) | `/authorize` only accepts `response_type=code`; semgrep rule blocks implicit grant patterns. | `routes/authorize.ts`, `semgrep.yml` |

---

## Out of scope (v1)

- SSRF from server-side HTTP calls (the only outbound call from resource-api is the JWKS fetch, to a known URL).
- XML/XXE — no XML parsing anywhere in the codebase.
- Subdomain takeover — not applicable to a local-only demo.

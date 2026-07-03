# Security implementation notes

A reference for every security decision in this codebase — what was done, where it lives, and why.

---

## Authentication

| Decision | File | Notes |
|---|---|---|
| No Basic Auth | [`apps/auth-server/src/routes/token.ts`](../apps/auth-server/src/routes/token.ts) | Only `authorization_code` and `refresh_token` grant types accepted |
| OAuth 2.1 with PKCE | [`apps/auth-server/src/routes/jwks.ts`](../apps/auth-server/src/routes/jwks.ts) | `.well-known/openid-configuration` endpoint |
| Brute-force protection | [`apps/auth-server/src/middleware/loginLimiter.ts`](../apps/auth-server/src/middleware/loginLimiter.ts) | Per-IP+username counter, exponential backoff, `Retry-After` header |
| HTTPS only | [`infra/docker-compose.yml`](../infra/docker-compose.yml) | Caddy reverse proxy with automatic TLS; HSTS via helmet |

## JWT

| Decision | File | Notes |
|---|---|---|
| RS256 signing key | [`packages/crypto-utils/src/keys.ts`](../packages/crypto-utils/src/keys.ts) | 2048-bit, generated once and persisted in `.keys/` |
| Algorithm pinned server-side | [`packages/crypto-utils/src/jwt.ts`](../packages/crypto-utils/src/jwt.ts) | `algorithms: ['RS256']` hardcoded in `verifyAccessToken`; header `alg` is ignored |
| Short TTL | [`apps/auth-server/src/config.ts`](../apps/auth-server/src/config.ts) | `ACCESS_TOKEN_TTL_SECONDS=600` (10 min) |
| No PII in payload | [`packages/shared-schemas/src/jwt.ts`](../packages/shared-schemas/src/jwt.ts) | `AccessTokenClaimsSchema.strict()` + `assertNoPiiClaims()` |

## OAuth flow

| Decision | File | Notes |
|---|---|---|
| Exact `redirect_uri` match | [`apps/auth-server/src/clients.ts`](../apps/auth-server/src/clients.ts) | `redirectUriAllowed()` — exact string, no wildcards |
| Code flow only (no implicit) | [`apps/auth-server/src/routes/authorize.ts`](../apps/auth-server/src/routes/authorize.ts) | `response_type=code` only; implicit rejected |
| `state` required | [`packages/shared-schemas/src/oauth.ts`](../packages/shared-schemas/src/oauth.ts) | `state` min-length 8, required in `AuthorizeQuerySchema` |
| PKCE S256 mandatory | [`apps/auth-server/src/routes/token.ts`](../apps/auth-server/src/routes/token.ts) | `verifyPkceS256()` called on every code exchange |
| Narrow scopes per client | [`apps/auth-server/src/clients.ts`](../apps/auth-server/src/clients.ts) | `allowed_scopes` allowlist per client entry |

## Access control

| Decision | File | Notes |
|---|---|---|
| Rate limiting on all endpoints | [`apps/auth-server/src/server.ts`](../apps/auth-server/src/server.ts), [`apps/resource-api/src/server.ts`](../apps/resource-api/src/server.ts) | `@fastify/rate-limit`; 20/min on `/token`, 300/min on resource API |
| HSTS | Both `server.ts` files | `@fastify/helmet` `strictTransportSecurity: { maxAge: 31536000 }` |
| No directory listing | Both `server.ts` files | Fastify serves no static files with directory listing |
| Internal endpoints gated | [`apps/auth-server/src/routes/jwks.ts`](../apps/auth-server/src/routes/jwks.ts) | JWKS is public (needed by resource); no admin routes exposed |

## Input validation

| Decision | File | Notes |
|---|---|---|
| Correct HTTP verbs | [`apps/resource-api/src/routes/notes.ts`](../apps/resource-api/src/routes/notes.ts) | GET/POST/PATCH/DELETE — no verb tunneling |
| `Content-Type` validated | [`apps/auth-server/src/server.ts`](../apps/auth-server/src/server.ts) | `preValidation` hook rejects non-form-urlencoded on token endpoint |
| All input through Zod | [`packages/shared-schemas/src/`](../packages/shared-schemas/src/) | Every request body parsed through schemas before use |
| Tokens never in URLs | [`apps/client-web/src/auth/flow.ts`](../apps/client-web/src/auth/flow.ts), [`semgrep.yml`](../semgrep.yml) | Tokens sent in `Authorization` header only; semgrep rule enforces this |
| Request ID on every request | Both `server.ts` files | `genReqId: () => uuidv7()` included in every Pino log line |

## Processing

| Decision | File | Notes |
|---|---|---|
| Every endpoint authenticated | [`apps/resource-api/src/auth.ts`](../apps/resource-api/src/auth.ts) | `requireAuth` + `requireScope` on every route; test verifies it |
| `/me` not `/users/:id` | [`apps/resource-api/src/routes/me.ts`](../apps/resource-api/src/routes/me.ts) | Subject derived from verified JWT — no user ID in URL |
| UUIDs not sequential IDs | [`apps/auth-server/src/store/users.ts`](../apps/auth-server/src/store/users.ts), [`apps/resource-api/src/routes/notes.ts`](../apps/resource-api/src/routes/notes.ts) | `uuid v7` everywhere |
| No XML parsing | N/A | XXE is a non-issue — nothing in the codebase parses XML |

## Output & security headers

| Decision | File | Notes |
|---|---|---|
| `X-Content-Type-Options` | Both `server.ts` via `@fastify/helmet` | `noSniff: true` |
| `X-Frame-Options` | Both `server.ts` via `@fastify/helmet` | `frameguard: { action: 'deny' }` |
| `Content-Security-Policy` | Both `server.ts` | Explicit `defaultSrc: ["'none'"]`, restricted `formAction` |
| Server header stripped | Both `server.ts` | `onSend` hook removes `Server` and `X-Powered-By` |
| Response schemas strict | [`packages/shared-schemas/src/jwt.ts`](../packages/shared-schemas/src/jwt.ts), [`packages/shared-schemas/src/notes.ts`](../packages/shared-schemas/src/notes.ts) | `.strict()` on all response schemas — extra fields stripped |
| Correct HTTP status codes | [`apps/resource-api/src/auth.ts`](../apps/resource-api/src/auth.ts) | 401 = missing/invalid token, 403 = insufficient scope, 404 = not found |

## CI

| Decision | File | Notes |
|---|---|---|
| Automated tests | [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) | Vitest (unit) + Playwright (E2E + a11y) |
| Code review required | [`.github/CODEOWNERS`](../.github/CODEOWNERS) | All files owned — no self-merge |
| SAST | [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) | Semgrep `p/owasp-top-ten` + `p/javascript` + custom rules |
| Secrets not in repo | [`.env.example`](../.env.example), [`.gitignore`](../.gitignore) | `.env` gitignored; gitleaks scans PRs |
| Dependency audit | [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) | `pnpm audit --audit-level=high` |

## Monitoring

| Decision | File | Notes |
|---|---|---|
| Structured JSON logging | Both `server.ts` | Pino with `redact` — strips `Authorization`, `password`, token fields |
| 401 burst detection | [`apps/resource-api/src/server.ts`](../apps/resource-api/src/server.ts) | `onResponse` hook counts per-IP 401s; logs `WARN anomaly: 401 burst` at ≥10 |
| Audit trail | [`apps/auth-server/src/store/audit.ts`](../apps/auth-server/src/store/audit.ts) | Logs login attempts, code issue, token mint, refresh rotation, revocation |
| Alerting setup | [`docs/monitoring.md`](./monitoring.md) | How to pipe Pino → Loki → Grafana Alerting |
| IDS setup | [`docs/monitoring.md`](./monitoring.md) | fail2ban config for the Caddy log format |

# oauth-scopes

A monorepo that walks through a complete OAuth 2.1 authorization flow — from the browser clicking "Login" all the way through PKCE, token issuance, refresh rotation, and scope-gated API calls.

Three apps, each doing one job. They talk to each other exactly as they would in a real deployment.

---

## How it's structured

```
apps/
  auth-server/     OAuth 2.1 authorization server (Fastify + SQLite)
  resource-api/    Scope-protected REST API        (Fastify + SQLite)
  client-web/      PKCE browser client             (Vite + React + TypeScript)

packages/
  crypto-utils/    PKCE helpers, JWT sign/verify, RS256 key management
  shared-schemas/  Zod schemas shared across all three apps

docs/
  oauth-flow.md       Full sequence diagram of the auth flow
  security-notes.md   Every security decision and where it lives in code
  threat-model.md     STRIDE threat analysis
  monitoring.md       Logging → Loki → Grafana alerting setup

.github/
  workflows/ci.yml    CI: tests, Playwright E2E, Semgrep SAST, gitleaks, audit

semgrep.yml          Custom rules: no token in URL, block alg:none, block implicit grant
```

---

## What each app does

### auth-server (`:4000`)

The authorization server. Handles the full OAuth 2.1 flow:

- Serves the login form and issues authorization codes
- Exchanges codes for access tokens (RS256-signed JWTs, 10-minute TTL)
- Issues opaque refresh tokens stored as argon2id hashes
- Rotates refresh tokens on every use — detects reuse and revokes the entire family
- Exposes a JWKS endpoint so the resource API can verify tokens without a callback

Key files:
- [apps/auth-server/src/routes/authorize.ts](apps/auth-server/src/routes/authorize.ts) — auth code issuance
- [apps/auth-server/src/routes/token.ts](apps/auth-server/src/routes/token.ts) — token exchange + refresh rotation
- [apps/auth-server/src/store/refresh.ts](apps/auth-server/src/store/refresh.ts) — rotation + reuse detection logic
- [apps/auth-server/src/middleware/loginLimiter.ts](apps/auth-server/src/middleware/loginLimiter.ts) — per-IP brute-force protection

### resource-api (`:4001`)

The protected API. Validates JWTs independently using the auth server's JWKS endpoint.

- Every route requires a valid Bearer token
- Scope is checked per route (`notes:read`, `notes:write`, `profile:read`)
- Returns `401` for missing/invalid tokens, `403` for insufficient scope

Key files:
- [apps/resource-api/src/auth.ts](apps/resource-api/src/auth.ts) — `requireAuth` and `requireScope` middleware
- [apps/resource-api/src/routes/notes.ts](apps/resource-api/src/routes/notes.ts) — the protected resource
- [apps/resource-api/src/routes/me.ts](apps/resource-api/src/routes/me.ts) — `/me` endpoint (sub from JWT, never from URL)

### client-web (`:5173`)

The browser client. Does PKCE entirely using the WebCrypto API — no library needed.

- Generates the code verifier and S256 challenge before redirecting
- Stores the access token in memory only (never localStorage)
- Stores the refresh token in `sessionStorage`
- Supports English, Spanish, and Arabic (RTL) via i18next
- Passes WCAG 2.2 AA — axe runs in CI on every Playwright test

Key files:
- [apps/client-web/src/auth/pkce.ts](apps/client-web/src/auth/pkce.ts) — PKCE via WebCrypto
- [apps/client-web/src/auth/flow.ts](apps/client-web/src/auth/flow.ts) — full OAuth flow orchestration
- [apps/client-web/src/i18n/index.ts](apps/client-web/src/i18n/index.ts) — i18n + RTL setup

### Shared packages

- **crypto-utils** — PKCE `generateVerifier` / `computeChallenge`, `signAccessToken`, `verifyAccessToken`, RS256 key generation. Used by both auth-server and client-web.
- **shared-schemas** — Zod schemas for OAuth requests, JWT claims, notes, and scopes. The single source of truth for shapes across all three apps.

---

## Quick start

**Prerequisites:** Node ≥ 22, pnpm 9 (`npm i -g pnpm`)

```sh
cp .env.example .env     # defaults work as-is
pnpm install
pnpm dev                 # starts all three apps in parallel
```

Open **http://localhost:5173**

Demo credentials: `alice` / `correct-horse-battery-staple`

### Tests

```sh
pnpm test          # Vitest unit + integration (all packages)
pnpm test:e2e      # Playwright E2E + axe a11y (dev servers must be running)
```

---

## Verifying the security behavior

```sh
# A read-only token is rejected on write routes
curl -X POST http://localhost:4001/notes \
  -H "Authorization: Bearer <read_only_token>" \
  -H "Content-Type: application/json" \
  -d '{"title":"test"}'
# → 403 + WWW-Authenticate: Bearer error="insufficient_scope"

# Token request without a PKCE verifier fails
curl -X POST http://localhost:4000/token \
  -d "grant_type=authorization_code&code=anything&client_id=client-web&redirect_uri=http://localhost:5173/callback"
# → 400 invalid_request

# Check security headers
curl -sI http://localhost:4001/health
# → Content-Security-Policy, X-Content-Type-Options, Strict-Transport-Security
# → no Server or X-Powered-By header
```

---

## Notes

- Pure OAuth 2.1 — no OIDC `id_token`. Adding `/userinfo` would be a small step.
- The `alice` user is seeded from code. There's no registration flow.
- `docker-compose.yml` with Caddy is a local TLS helper, not a production config.

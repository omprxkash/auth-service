# jwt-authentication

A production-grade JWT authentication service built the way I'd actually want to use one: RS256-signed tokens, refresh token rotation with family-based reuse detection, a Redis blocklist for revocation, and role-based access control — all wired up in a clean Express API backed by PostgreSQL.

## What it does & why I built it

Most tutorials stop at "sign a JWT and check it." Real apps need more:

- Tokens that can actually be revoked (not just "wait for expiry")
- Refresh tokens that rotate so a stolen token can only be used once before it's detected
- A way to spot if someone replays an old refresh token and immediately lock down their entire session family
- Role gating so an admin route can't be hit by regular users

This service solves all of that in a single REST API you can drop behind any frontend.

## Security features

| Feature | How |
|---|---|
| **RS256 signatures** | Private key signs, public key verifies. The signing key never leaves the server. |
| **Short-lived access tokens** | 15-minute expiry limits the damage window from a leaked token. |
| **httpOnly refresh cookies** | Refresh tokens are stored in a `httpOnly`, `SameSite=Strict` cookie — inaccessible to JavaScript. |
| **Refresh token rotation** | Every use of a refresh token issues a new one and revokes the old one. |
| **Family-based reuse detection** | Tokens belong to a family. If an already-revoked token is replayed, the entire family is revoked immediately. |
| **Redis blocklist** | On logout, the access token's `jti` is blocklisted with a TTL equal to its remaining lifetime. |
| **RBAC** | Role-based access control with `USER` and `ADMIN` roles enforced per-route. |
| **Rate limiting** | Login endpoint is capped at 5 requests/minute/IP via Redis-backed rate limiter. |
| **Helmet** | Security headers on every response. |

## Tech stack

- **Runtime**: Node 20 + TypeScript + Express 4
- **Tokens**: `jsonwebtoken@9` (RS256 keypair)
- **Hashing**: `bcrypt@5` (12 salt rounds)
- **Database**: PostgreSQL 16 + Prisma ORM
- **Cache / Blocklist**: Redis 7 (`ioredis`)
- **Validation**: Zod
- **Rate limiting**: `rate-limiter-flexible`
- **Tests**: Vitest + Supertest
- **Infra**: Docker Compose

## API endpoints

### Register
```bash
curl -c cookies.txt -X POST http://localhost:4000/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"you@example.com","password":"supersecret"}'
```
Returns `{ user, accessToken }` and sets a `refresh_token` httpOnly cookie.

### Login
```bash
curl -c cookies.txt -X POST http://localhost:4000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"you@example.com","password":"supersecret"}'
```

### Get current user
```bash
curl -H "Authorization: Bearer <accessToken>" http://localhost:4000/users/me
```

### Refresh access token
```bash
curl -b cookies.txt -c cookies.txt -X POST http://localhost:4000/auth/refresh
```
Rotates the refresh cookie and returns a new `{ accessToken }`.

### Logout
```bash
curl -b cookies.txt -X POST http://localhost:4000/auth/logout \
  -H "Authorization: Bearer <accessToken>"
```
Blocklists the access token's `jti` and revokes the refresh token family.

### Admin — list all users
```bash
curl -H "Authorization: Bearer <adminAccessToken>" http://localhost:4000/admin/users
```
Returns 403 for `USER` role, 200 for `ADMIN`.

## Quick start

### With Docker (recommended)

**1. Generate RSA keys**
```bash
bash scripts/generate-keys.sh
```

**2. Create .env**
```bash
cp .env.example .env
# Edit JWT_ISSUER and JWT_AUDIENCE if you want custom values
```

**3. Start everything**
```bash
docker compose up --build
```

The API is live at `http://localhost:4000`. Migrations run automatically on container start.

### Without Docker

```bash
npm install
bash scripts/generate-keys.sh
cp .env.example .env
# Edit DATABASE_URL and REDIS_URL to point at your local instances

npm run prisma:dev   # creates/runs migrations
npm run dev          # starts ts-node server
```

## How it works

### Authentication flow

```mermaid
sequenceDiagram
  participant C as Client
  participant A as API
  participant DB as PostgreSQL
  participant R as Redis

  C->>A: POST /auth/login
  A->>DB: Verify credentials
  DB-->>A: User found
  A->>A: Sign access token (RS256, 15m)
  A->>A: Sign refresh token (RS256, 7d, familyId)
  A->>DB: Store sha256(refreshToken) with familyId
  A-->>C: { accessToken } + httpOnly refresh cookie

  C->>A: GET /users/me (Bearer accessToken)
  A->>A: Verify RS256 signature
  A->>R: Check jti blocklist
  R-->>A: Not blocked
  A-->>C: { user }

  C->>A: POST /auth/refresh (refresh cookie)
  A->>A: Verify refresh token
  A->>DB: Lookup sha256(token)
  alt Token is revoked
    A->>DB: Revoke entire familyId
    A-->>C: 401 Token reuse detected
  else Token is valid
    A->>DB: Revoke old row
    A->>DB: Insert new refresh token (same familyId)
    A-->>C: { accessToken } + new refresh cookie
  end

  C->>A: POST /auth/logout (Bearer + refresh cookie)
  A->>R: SET blocklist:jti:<jti> TTL=remaining
  A->>DB: Revoke refresh family
  A-->>C: 204 No Content
```

## Project structure

```
src/
├── config/
│   ├── env.ts          # Zod-validated env vars
│   └── keys.ts         # Load PEM keys from disk
├── controllers/
│   ├── auth.controller.ts
│   └── user.controller.ts
├── middleware/
│   ├── authenticate.ts  # Verify RS256 + check blocklist
│   ├── authorize.ts     # RBAC role guard
│   ├── errorHandler.ts
│   ├── rateLimit.ts     # Redis-backed rate limiter
│   └── validate.ts      # Zod body validation
├── prisma/
│   └── schema.prisma
├── routes/
│   ├── auth.routes.ts
│   ├── user.routes.ts
│   └── admin.routes.ts
├── services/
│   ├── auth.service.ts      # register / login / refresh / logout
│   ├── blocklist.service.ts # Redis jti blocklist
│   └── token.service.ts     # RS256 sign/verify + sha256 hash
├── utils/
│   ├── asyncHandler.ts
│   └── password.ts
└── server.ts
```

## Testing

Tests require a running PostgreSQL and Redis instance (or you can use the Docker Compose setup).

```bash
# Run all tests
npm test

# Watch mode
npm run test:watch
```

The test suite covers:
- Registration, login, `/users/me`, logout + blocklist verification
- Refresh token rotation (new cookie on each refresh)
- Reuse detection (replaying a used refresh token revokes the whole family)
- RBAC (USER blocked from `/admin/users`, ADMIN allowed)

## Security notes & known limitations

- **Key rotation**: The current setup uses a single RS256 keypair. For production, implement key rotation with a JWKS endpoint and short key lifetimes.
- **Token storage on client**: The access token is returned in the JSON response body — store it in memory (not localStorage) on the frontend.
- **HTTPS required**: The `Secure` flag on the refresh cookie is only set in production. You must run HTTPS in production for the cookie to work as intended.
- **Rate limiting**: The login limiter is per-IP. Behind a load balancer with shared Redis, this works correctly. Adjust thresholds based on your traffic patterns.
- **Refresh token cleanup**: Expired/revoked tokens accumulate in PostgreSQL. Add a scheduled job to prune `WHERE revoked = true OR expiresAt < now()`.

## License

MIT — see [LICENSE](LICENSE).

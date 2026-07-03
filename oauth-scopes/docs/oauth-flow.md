# OAuth 2.1 Authorization Code + PKCE Flow

## Actors

| Actor | App | Port |
|---|---|---|
| User | Browser | — |
| Client | `client-web` | 5173 |
| Authorization Server | `auth-server` | 4000 |
| Resource Server | `resource-api` | 4001 |

## Sequence

```
User          Client-web           Auth-server           Resource-api
 |                |                     |                      |
 | click Login    |                     |                      |
 |--------------->|                     |                      |
 |                | generate verifier   |                      |
 |                | + S256 challenge    |                      |
 |                | + random state      |                      |
 |                |                     |                      |
 |                | GET /authorize      |                      |
 |                |-------------------->|                      |
 |                |                     | validate client_id   |
 |                |                     | validate redirect_uri|
 |                |                     | (exact match)        |
 |                |                     | validate state ✓     |
 |                |                     | validate PKCE method |
 |  HTML login form                      |                      |
 |<-------------------------------------------               |
 |                |                     |                      |
 | POST /authorize (user+pass)           |                      |
 |--------------->|                     |                      |
 |                | forwards to         |                      |
 |                |-------------------->|                      |
 |                |                     | verify password      |
 |                |                     | (argon2id)           |
 |                |                     | issue auth code      |
 |                |                     | store SHA-256 hash   |
 |                | 302 redirect +code  |                      |
 |<-------------------------------------------               |
 |                |                     |                      |
 | GET /callback?code=…&state=…          |                      |
 |--------------->|                     |                      |
 |                | verify state ✓      |                      |
 |                |                     |                      |
 |                | POST /token         |                      |
 |                | {code, verifier,    |                      |
 |                |  redirect_uri,      |                      |
 |                |  client_id}         |                      |
 |                |-------------------->|                      |
 |                |                     | consume code (atomic)|
 |                |                     | verify PKCE S256 ✓  |
 |                |                     | verify redirect_uri  |
 |                |                     | sign RS256 JWT       |
 |                |                     | (10 min TTL)         |
 |                |                     | issue opaque refresh |
 |                |                     | (30 day, hashed)     |
 |                | {access, refresh}   |                      |
 |<-------------------------------------------               |
 |                |                     |                      |
 |                | access_token → RAM  |                      |
 |                | refresh_token → sessionStorage             |
 |                |                     |                      |
 |                | GET /notes          |                      |
 |                | Authorization: Bearer <at>                 |
 |                |-------------------------------------------->
 |                |                     |                      | verify JWT
 |                |                     |                      | (JWKS, RS256)
 |                |                     |                      | check scope
 |                |                     |                      | notes:read ✓
 |                |              [{notes…}]                   |
 |<-----------------------------------------------------------
```

## Scope catalog

| Scope | Resource endpoint | Effect |
|---|---|---|
| `profile:read` | `GET /me` | Read own sub + granted scopes |
| `notes:read` | `GET /notes`, `GET /notes/:id` | List and view own notes |
| `notes:write` | `POST /notes`, `PATCH /notes/:id`, `DELETE /notes/:id` | Create, update, delete own notes |

## Refresh token rotation

- Every use of a refresh token atomically marks it `rotated_at` and issues a fresh token with the same `family_id`.
- If a **previously rotated** token is presented again, the entire family is revoked and an `audit_log` entry is written (`refresh_reuse_detected`).
- This limits the damage window when a refresh token is stolen: the legitimate client's next use trips the detector.

## PKCE security properties

- `code_challenge_method = S256` only — `plain` is rejected.
- The verifier is never sent to the auth server during `/authorize`; it travels only on the back-channel `/token` request.
- Even if the authorization code is intercepted in the redirect URL, it is useless without the verifier (which only the originating client has).

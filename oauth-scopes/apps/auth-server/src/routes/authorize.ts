import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { AuthorizeQuerySchema } from "@oauth-scopes/shared-schemas";
import { filterRequestedScopes, getClient, redirectUriAllowed } from "../clients.js";
import { issueAuthCode } from "../store/codes.js";
import { findUserByUsername, verifyPassword } from "../store/users.js";
import { isLockedOut, recordAttempt } from "../middleware/loginLimiter.js";
import { writeAudit } from "../store/audit.js";

/**
 * GET /authorize — renders a minimal HTML login+consent form.
 * POST /authorize — validates the user, issues a code, redirects back.
 *
 * Strict redirect_uri matching, mandatory state, mandatory PKCE S256.
 */
export async function authorizeRoutes(app: FastifyInstance): Promise<void> {
  app.get("/authorize", async (req, reply) => {
    const parsed = AuthorizeQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return reply.code(400).type("text/plain").send(`invalid_request: ${parsed.error.message}`);
    }
    const q = parsed.data;
    const client = getClient(q.client_id);
    if (!client) return reply.code(400).type("text/plain").send("invalid_client");
    if (!redirectUriAllowed(client, q.redirect_uri)) {
      return reply.code(400).type("text/plain").send("invalid_redirect_uri");
    }
    const grantedScopes = filterRequestedScopes(client, q.scope);
    if (grantedScopes.length === 0) {
      return reply.code(400).type("text/plain").send("invalid_scope");
    }
    return reply.type("text/html").send(renderLoginPage(req.url, grantedScopes));
  });

  app.post("/authorize", async (req, reply) => {
    const parsed = AuthorizeQuerySchema.safeParse(req.query);
    if (!parsed.success) return reply.code(400).type("text/plain").send("invalid_request");
    const q = parsed.data;
    const client = getClient(q.client_id);
    if (!client) return reply.code(400).type("text/plain").send("invalid_client");
    if (!redirectUriAllowed(client, q.redirect_uri)) {
      return reply.code(400).type("text/plain").send("invalid_redirect_uri");
    }

    const body = (req.body ?? {}) as { username?: string; password?: string };
    const username = (body.username ?? "").trim();
    const password = body.password ?? "";
    if (!username || !password) {
      return reply.code(400).type("text/plain").send("invalid_request");
    }

    const ip = req.ip;
    const lock = isLockedOut(ip, username);
    if (lock.locked) {
      reply.header("Retry-After", String(lock.retryAfter));
      return reply.code(429).type("text/plain").send("rate_limited");
    }

    const user = findUserByUsername(username);
    if (!user || !(await verifyPassword(user, password))) {
      recordAttempt(ip, username, false);
      writeAudit({ event: "login_failed", subject: username });
      return reply.code(401).type("text/plain").send("invalid_credentials");
    }
    recordAttempt(ip, username, true);

    const grantedScopes = filterRequestedScopes(client, q.scope);
    if (grantedScopes.length === 0) {
      return reply.code(400).type("text/plain").send("invalid_scope");
    }
    const code = issueAuthCode({
      client_id: client.client_id,
      user_id: user.id,
      redirect_uri: q.redirect_uri,
      scope: grantedScopes.join(" "),
      code_challenge: q.code_challenge,
    });
    writeAudit({ event: "auth_code_issued", subject: user.id, detail: client.client_id });

    const url = new URL(q.redirect_uri);
    url.searchParams.set("code", code);
    url.searchParams.set("state", q.state);
    return reply.redirect(url.toString(), 302);
  });
}

function renderLoginPage(actionUrl: string, scopes: string[]): string {
  const escapedAction = escapeAttr(actionUrl);
  const scopeList = scopes.map((s) => `<li><code>${escapeText(s)}</code></li>`).join("");
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Sign in &middot; oauth-scopes demo</title>
  <style>
    :root { color-scheme: light dark; }
    body { font-family: system-ui, sans-serif; max-width: 28rem; margin: 3rem auto; padding: 1rem; }
    h1 { font-size: 1.25rem; }
    label { display: block; margin-top: 1rem; }
    input { width: 100%; padding: 0.5rem; font-size: 1rem; box-sizing: border-box; }
    button { margin-top: 1.5rem; padding: 0.6rem 1rem; font-size: 1rem; cursor: pointer; }
    ul { padding-inline-start: 1.25rem; }
    .scopes { background: rgba(127,127,127,0.1); padding: 0.75rem 1rem; border-radius: 0.5rem; }
  </style>
</head>
<body>
  <h1>Authorize <em>client-web</em></h1>
  <p>The application is requesting these permissions:</p>
  <div class="scopes" aria-label="Requested scopes"><ul>${scopeList}</ul></div>
  <form method="POST" action="${escapedAction}" autocomplete="off">
    <label>Username
      <input name="username" type="text" required autocomplete="username" />
    </label>
    <label>Password
      <input name="password" type="password" required autocomplete="current-password" />
    </label>
    <button type="submit">Sign in &amp; consent</button>
  </form>
  <p style="opacity:0.7;font-size:0.85rem;margin-top:2rem;">
    Demo credentials: <code>alice</code> / <code>correct-horse-battery-staple</code>
  </p>
</body>
</html>`;
}

function escapeText(s: string): string {
  return s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c] as string));
}
function escapeAttr(s: string): string {
  return s.replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string),
  );
}

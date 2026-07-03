import type { Scope } from "@oauth-scopes/shared-schemas";

export interface OAuthClient {
  client_id: string;
  redirect_uris: string[];
  allowed_scopes: Scope[];
  is_public: boolean;
}

/**
 * Static client registry. In production these live in a database with
 * admin tooling — keeping them in code here makes the trust boundary obvious.
 *
 * Note: redirect_uris are matched by exact string equality (no wildcards).
 */
export const CLIENTS: ReadonlyMap<string, OAuthClient> = new Map<string, OAuthClient>([
  [
    "client-web",
    {
      client_id: "client-web",
      redirect_uris: ["http://localhost:5173/callback"],
      allowed_scopes: ["profile:read", "notes:read", "notes:write"],
      is_public: true,
    },
  ],
]);

export function getClient(id: string): OAuthClient | undefined {
  return CLIENTS.get(id);
}

export function redirectUriAllowed(client: OAuthClient, uri: string): boolean {
  return client.redirect_uris.includes(uri);
}

export function filterRequestedScopes(client: OAuthClient, requested: Scope[]): Scope[] {
  const allowed = new Set(client.allowed_scopes);
  return requested.filter((s) => allowed.has(s));
}

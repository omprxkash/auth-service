/**
 * Token storage strategy.
 *
 * Access tokens live in memory only — that minimises XSS blast radius.
 * Refresh tokens go in sessionStorage, which dies with the tab. (For a real
 * production app you'd want refresh tokens in an httpOnly cookie set by a
 * backend-for-frontend.)
 */
const REFRESH_KEY = "oauth_demo_refresh";

let accessToken: string | null = null;
let accessTokenExp = 0;
let scope = "";

export function setTokens(tokens: { access_token: string; expires_in: number; refresh_token: string; scope: string }) {
  accessToken = tokens.access_token;
  accessTokenExp = Date.now() + tokens.expires_in * 1000;
  scope = tokens.scope;
  sessionStorage.setItem(REFRESH_KEY, tokens.refresh_token);
}

export function getAccessToken(): string | null {
  return accessToken && Date.now() < accessTokenExp - 5000 ? accessToken : null;
}

export function getScope(): string {
  return scope;
}

export function getRefreshToken(): string | null {
  return sessionStorage.getItem(REFRESH_KEY);
}

export function clearTokens() {
  accessToken = null;
  accessTokenExp = 0;
  scope = "";
  sessionStorage.removeItem(REFRESH_KEY);
}

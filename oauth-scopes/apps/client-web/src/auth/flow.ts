import { authConfig } from "./config.js";
import { createState, createVerifier, deriveChallengeS256 } from "./pkce.js";
import {
  clearTokens,
  getAccessToken,
  getRefreshToken,
  setTokens,
} from "./store.js";

const PENDING_KEY = "oauth_demo_pending";

interface PendingAuth {
  state: string;
  verifier: string;
  scope: string;
  returnTo: string;
}

export async function beginLogin(scope: string = authConfig.scopes.join(" "), returnTo = "/"): Promise<void> {
  const verifier = createVerifier();
  const challenge = await deriveChallengeS256(verifier);
  const state = createState();
  const pending: PendingAuth = { state, verifier, scope, returnTo };
  sessionStorage.setItem(PENDING_KEY, JSON.stringify(pending));

  const url = new URL(`${authConfig.authBase}/authorize`);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", authConfig.clientId);
  url.searchParams.set("redirect_uri", authConfig.redirectUri);
  url.searchParams.set("scope", scope);
  url.searchParams.set("state", state);
  url.searchParams.set("code_challenge", challenge);
  url.searchParams.set("code_challenge_method", "S256");
  window.location.assign(url.toString());
}

export async function completeLogin(search: string): Promise<string> {
  const params = new URLSearchParams(search);
  const code = params.get("code");
  const state = params.get("state");
  const raw = sessionStorage.getItem(PENDING_KEY);
  sessionStorage.removeItem(PENDING_KEY);
  if (!code || !state || !raw) throw new Error("invalid_callback");
  const pending = JSON.parse(raw) as PendingAuth;
  if (state !== pending.state) throw new Error("state_mismatch");

  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: authConfig.redirectUri,
    client_id: authConfig.clientId,
    code_verifier: pending.verifier,
  });
  const res = await fetch(`${authConfig.authBase}/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!res.ok) throw new Error(`token_error_${res.status}`);
  const tokens = await res.json();
  setTokens(tokens);
  return pending.returnTo;
}

export async function refreshIfPossible(): Promise<boolean> {
  const refresh = getRefreshToken();
  if (!refresh) return false;
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: refresh,
    client_id: authConfig.clientId,
  });
  const res = await fetch(`${authConfig.authBase}/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!res.ok) {
    clearTokens();
    return false;
  }
  const tokens = await res.json();
  setTokens(tokens);
  return true;
}

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  let token = getAccessToken();
  if (!token) {
    const refreshed = await refreshIfPossible();
    if (refreshed) token = getAccessToken();
  }
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const res = await fetch(input, { ...init, headers });
  if (res.status !== 401) return res;

  const refreshed = await refreshIfPossible();
  if (!refreshed) return res;
  const newToken = getAccessToken();
  headers.set("Authorization", `Bearer ${newToken}`);
  return fetch(input, { ...init, headers });
}

export function logout(): void {
  clearTokens();
}

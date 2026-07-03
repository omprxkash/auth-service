import { describe, it, expect, beforeAll } from "vitest";
import { buildServer } from "../server.js";
import { createCodeVerifier, deriveCodeChallengeS256 } from "@oauth-scopes/crypto-utils";
import { issueAuthCode } from "../store/codes.js";
import { findUserByUsername } from "../store/users.js";

let app: Awaited<ReturnType<typeof buildServer>>;

beforeAll(async () => {
  app = await buildServer();
  await app.ready();
});

describe("POST /token — authorization_code", () => {
  async function setupCode(scope = "notes:read notes:write") {
    const user = findUserByUsername("alice");
    if (!user) throw new Error("alice not seeded");
    const verifier = createCodeVerifier();
    const challenge = deriveCodeChallengeS256(verifier);
    const code = issueAuthCode({
      client_id: "client-web",
      user_id: user.id,
      redirect_uri: "http://localhost:5173/callback",
      scope,
      code_challenge: challenge,
    });
    return { code, verifier };
  }

  it("exchanges a valid code for tokens", async () => {
    const { code, verifier } = await setupCode();
    const res = await app.inject({
      method: "POST",
      url: "/token",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      payload: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: "http://localhost:5173/callback",
        client_id: "client-web",
        code_verifier: verifier,
      }).toString(),
    });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body).toHaveProperty("access_token");
    expect(body).toHaveProperty("refresh_token");
    expect(body.token_type).toBe("Bearer");
    expect(body.expires_in).toBe(600);
  });

  it("rejects a replayed code (single-use)", async () => {
    const { code, verifier } = await setupCode();
    const params = new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: "http://localhost:5173/callback",
      client_id: "client-web",
      code_verifier: verifier,
    }).toString();
    const first = await app.inject({
      method: "POST",
      url: "/token",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      payload: params,
    });
    expect(first.statusCode).toBe(200);
    const second = await app.inject({
      method: "POST",
      url: "/token",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      payload: params,
    });
    expect(second.statusCode).toBe(400);
    expect(JSON.parse(second.body).error).toBe("invalid_grant");
  });

  it("rejects wrong code_verifier (PKCE mismatch)", async () => {
    const { code } = await setupCode();
    const wrongVerifier = createCodeVerifier();
    const res = await app.inject({
      method: "POST",
      url: "/token",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      payload: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: "http://localhost:5173/callback",
        client_id: "client-web",
        code_verifier: wrongVerifier,
      }).toString(),
    });
    expect(res.statusCode).toBe(400);
    expect(JSON.parse(res.body).error).toBe("invalid_grant");
  });

  it("rejects tampered redirect_uri", async () => {
    const { code, verifier } = await setupCode();
    const res = await app.inject({
      method: "POST",
      url: "/token",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      payload: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: "http://evil.example.com/steal",
        client_id: "client-web",
        code_verifier: verifier,
      }).toString(),
    });
    expect(res.statusCode).toBe(400);
    expect(JSON.parse(res.body).error).toBe("invalid_grant");
  });
});

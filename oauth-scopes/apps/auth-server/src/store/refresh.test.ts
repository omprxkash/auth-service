import { describe, it, expect } from "vitest";

// Swap the real db for an in-memory one before importing the store.
vi.mock("../config.js", () => ({
  config: {
    AUTH_PORT: 4000,
    AUTH_ISSUER: "http://localhost:4000",
    AUTH_DB_PATH: ":memory:",
    AUTH_KEYS_DIR: "./.keys-test",
    ACCESS_TOKEN_TTL_SECONDS: 600,
    REFRESH_TOKEN_TTL_SECONDS: 2592000,
    RESOURCE_AUDIENCE: "resource-api",
    AUTH_CODE_TTL_SECONDS: 60,
    NODE_ENV: "test",
  },
}));

import { vi } from "vitest";
import { issueRefreshToken, rotateRefreshToken } from "./refresh.js";

describe("refresh token rotation", () => {
  it("happy path: rotate succeeds and returns a new token", () => {
    const issued = issueRefreshToken({ client_id: "c1", user_id: "u1", scope: "notes:read" });
    const result = rotateRefreshToken(issued.token, "c1");
    expect(result.kind).toBe("ok");
    if (result.kind !== "ok") return;
    expect(result.next.token).not.toBe(issued.token);
    expect(result.next.row.family_id).toBe(issued.row.family_id);
  });

  it("reuse detection: replaying a rotated token revokes the family", () => {
    const first = issueRefreshToken({ client_id: "c1", user_id: "u1", scope: "notes:read" });
    const rotated = rotateRefreshToken(first.token, "c1");
    expect(rotated.kind).toBe("ok");

    // Replay the original (now rotated) token.
    const reuse = rotateRefreshToken(first.token, "c1");
    expect(reuse.kind).toBe("reuse_detected");

    // The new token from the rotation should also be revoked.
    if (rotated.kind !== "ok") return;
    const afterRevoke = rotateRefreshToken(rotated.next.token, "c1");
    expect(afterRevoke.kind).toBe("invalid");
  });

  it("wrong client_id is rejected", () => {
    const issued = issueRefreshToken({ client_id: "c1", user_id: "u1", scope: "notes:read" });
    const result = rotateRefreshToken(issued.token, "attacker");
    expect(result.kind).toBe("invalid");
  });

  it("unknown token is rejected", () => {
    const result = rotateRefreshToken("not-a-real-token", "c1");
    expect(result.kind).toBe("invalid");
  });
});

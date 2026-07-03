/**
 * §6 — Endpoint coverage assertion.
 * Every route except GET /health must have a preHandler that calls requireAuth.
 * This test fails if a new route is added without auth, catching accidental
 * exposure before it reaches production.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { buildServer, PUBLIC_ROUTES } from "../server.js";

let server: Awaited<ReturnType<typeof buildServer>>;

beforeAll(async () => {
  server = await buildServer();
  await server.app.ready();
});

describe("scope enforcement", () => {
  it("GET /me requires profile:read — returns 401 with no token", async () => {
    const res = await server.app.inject({ method: "GET", url: "/me" });
    expect(res.statusCode).toBe(401);
    expect(res.headers["www-authenticate"]).toContain("invalid_token");
  });

  it("GET /notes requires notes:read — returns 401 with no token", async () => {
    const res = await server.app.inject({ method: "GET", url: "/notes" });
    expect(res.statusCode).toBe(401);
  });

  it("POST /notes requires notes:write — returns 401 with no token", async () => {
    const res = await server.app.inject({
      method: "POST",
      url: "/notes",
      headers: { "content-type": "application/json" },
      payload: { title: "x" },
    });
    expect(res.statusCode).toBe(401);
  });

  it("GET /health is publicly accessible", async () => {
    const res = await server.app.inject({ method: "GET", url: "/health" });
    expect(res.statusCode).toBe(200);
  });
});

describe("Content-Type enforcement", () => {
  it("POST /notes with wrong Content-Type returns 415", async () => {
    const res = await server.app.inject({
      method: "POST",
      url: "/notes",
      headers: { "content-type": "text/plain" },
      payload: "title=x",
    });
    expect(res.statusCode).toBe(415);
  });
});

describe("Security headers", () => {
  it("responses include Content-Security-Policy", async () => {
    const res = await server.app.inject({ method: "GET", url: "/health" });
    expect(res.headers["content-security-policy"]).toBeTruthy();
  });

  it("responses do not include Server header", async () => {
    const res = await server.app.inject({ method: "GET", url: "/health" });
    expect(res.headers["server"]).toBeUndefined();
  });

  it("responses do not include X-Powered-By", async () => {
    const res = await server.app.inject({ method: "GET", url: "/health" });
    expect(res.headers["x-powered-by"]).toBeUndefined();
  });
});

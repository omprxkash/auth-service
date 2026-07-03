import { vi } from "vitest";

vi.mock("./config.js", () => ({
  config: {
    RESOURCE_PORT: 4001,
    RESOURCE_DB_PATH: ":memory:",
    RESOURCE_EXPECTED_AUDIENCE: "resource-api",
    RESOURCE_JWKS_URL: "http://localhost:4000/.well-known/jwks.json",
    AUTH_ISSUER: "http://localhost:4000",
    NODE_ENV: "test",
  },
}));

import { vi } from "vitest";

// Point all tests at a transient in-memory SQLite database.
vi.mock("./config.js", () => ({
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

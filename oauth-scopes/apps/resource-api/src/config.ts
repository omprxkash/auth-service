import { z } from "zod";

const Env = z.object({
  RESOURCE_PORT: z.coerce.number().int().positive().default(4001),
  RESOURCE_DB_PATH: z.string().default("./.data/resource.sqlite"),
  RESOURCE_EXPECTED_AUDIENCE: z.string().default("resource-api"),
  RESOURCE_JWKS_URL: z.string().url().default("http://localhost:4000/.well-known/jwks.json"),
  AUTH_ISSUER: z.string().url().default("http://localhost:4000"),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
});

export const config = Env.parse(process.env);

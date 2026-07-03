import { z } from "zod";

const Env = z.object({
  AUTH_PORT: z.coerce.number().int().positive().default(4000),
  AUTH_ISSUER: z.string().url().default("http://localhost:4000"),
  AUTH_DB_PATH: z.string().default("./.data/auth.sqlite"),
  AUTH_KEYS_DIR: z.string().default("./.keys"),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().positive().default(600),
  REFRESH_TOKEN_TTL_SECONDS: z.coerce.number().int().positive().default(60 * 60 * 24 * 30),
  RESOURCE_AUDIENCE: z.string().default("resource-api"),
  AUTH_CODE_TTL_SECONDS: z.coerce.number().int().positive().default(60),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
});

export const config = Env.parse(process.env);
export type Config = typeof config;

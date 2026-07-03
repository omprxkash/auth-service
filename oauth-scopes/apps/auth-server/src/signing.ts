import { loadOrCreateSigningKey, type SigningKey } from "@oauth-scopes/crypto-utils";
import { config } from "./config.js";

let cached: Promise<SigningKey> | null = null;

export function getSigningKey(): Promise<SigningKey> {
  if (!cached) cached = loadOrCreateSigningKey(config.AUTH_KEYS_DIR);
  return cached;
}

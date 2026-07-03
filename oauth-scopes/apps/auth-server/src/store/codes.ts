import { sha256Hex, randomToken } from "@oauth-scopes/crypto-utils";
import { db, transaction } from "./db.js";
import { config } from "../config.js";

export interface AuthCode {
  code_hash: string;
  client_id: string;
  user_id: string;
  redirect_uri: string;
  scope: string;
  code_challenge: string;
  expires_at: number;
  consumed_at: number | null;
}

export function issueAuthCode(args: {
  client_id: string;
  user_id: string;
  redirect_uri: string;
  scope: string;
  code_challenge: string;
}): string {
  const code = randomToken(32);
  const hash = sha256Hex(code);
  const expires = Math.floor(Date.now() / 1000) + config.AUTH_CODE_TTL_SECONDS;
  db.prepare(
    `INSERT INTO auth_codes (code_hash, client_id, user_id, redirect_uri, scope, code_challenge, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(hash, args.client_id, args.user_id, args.redirect_uri, args.scope, args.code_challenge, expires);
  return code;
}

/**
 * Atomically consume an auth code: returns the row only if it was unconsumed
 * and unexpired. Marks consumed_at on success. Caller must still verify
 * client_id, redirect_uri, and PKCE.
 */
export function consumeAuthCode(code: string): AuthCode | null {
  const hash = sha256Hex(code);
  const now = Math.floor(Date.now() / 1000);
  return transaction(() => {
    const row = db
      .prepare(`SELECT * FROM auth_codes WHERE code_hash = ?`)
      .get(hash) as AuthCode | undefined;
    if (!row) return null;
    if (row.consumed_at) return null;
    if (row.expires_at < now) return null;
    db.prepare(`UPDATE auth_codes SET consumed_at = ? WHERE code_hash = ?`).run(now, hash);
    return row;
  });
}

import { randomToken, sha256Hex } from "@oauth-scopes/crypto-utils";
import { v7 as uuidv7 } from "uuid";
import { db, transaction } from "./db.js";
import { config } from "../config.js";
import { writeAudit } from "./audit.js";

export interface RefreshRow {
  token_hash: string;
  family_id: string;
  client_id: string;
  user_id: string;
  scope: string;
  issued_at: number;
  expires_at: number;
  rotated_at: number | null;
  revoked_at: number | null;
  revoked_reason: string | null;
}

export interface IssuedRefresh {
  token: string;
  row: RefreshRow;
}

export function issueRefreshToken(args: {
  client_id: string;
  user_id: string;
  scope: string;
  family_id?: string;
}): IssuedRefresh {
  const token = randomToken(32);
  const hash = sha256Hex(token);
  const now = Math.floor(Date.now() / 1000);
  const family_id = args.family_id ?? uuidv7();
  const row: RefreshRow = {
    token_hash: hash,
    family_id,
    client_id: args.client_id,
    user_id: args.user_id,
    scope: args.scope,
    issued_at: now,
    expires_at: now + config.REFRESH_TOKEN_TTL_SECONDS,
    rotated_at: null,
    revoked_at: null,
    revoked_reason: null,
  };
  db.prepare(
    `INSERT INTO refresh_tokens
       (token_hash, family_id, client_id, user_id, scope, issued_at, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(hash, family_id, args.client_id, args.user_id, args.scope, now, row.expires_at);
  return { token, row };
}

export type RotateResult =
  | { kind: "ok"; previous: RefreshRow; next: IssuedRefresh }
  | { kind: "reuse_detected"; family_id: string }
  | { kind: "invalid" };

/**
 * Atomically rotate a refresh token. Implements reuse detection:
 * if a token that has already been rotated (or revoked) is presented,
 * the entire family is revoked and an audit log entry is written.
 */
export function rotateRefreshToken(presented: string, presentingClientId: string): RotateResult {
  const hash = sha256Hex(presented);
  const now = Math.floor(Date.now() / 1000);

  return transaction((): RotateResult => {
    const row = db
      .prepare(`SELECT * FROM refresh_tokens WHERE token_hash = ?`)
      .get(hash) as RefreshRow | undefined;

    if (!row) return { kind: "invalid" };
    if (row.client_id !== presentingClientId) return { kind: "invalid" };
    if (row.expires_at < now) return { kind: "invalid" };

    if (row.rotated_at !== null) {
      // Token already rotated — genuine replay attack. Revoke the whole family.
      db.prepare(
        `UPDATE refresh_tokens
           SET revoked_at = COALESCE(revoked_at, ?), revoked_reason = COALESCE(revoked_reason, 'family_reuse')
           WHERE family_id = ?`,
      ).run(now, row.family_id);
      writeAudit({
        event: "refresh_reuse_detected",
        subject: row.user_id,
        detail: JSON.stringify({ family_id: row.family_id, client_id: row.client_id }),
      });
      return { kind: "reuse_detected", family_id: row.family_id };
    }

    if (row.revoked_at !== null) {
      // Family was already revoked by a prior reuse detection — just reject.
      return { kind: "invalid" };
    }

    db.prepare(`UPDATE refresh_tokens SET rotated_at = ? WHERE token_hash = ?`).run(now, hash);
    const next = issueRefreshToken({
      client_id: row.client_id,
      user_id: row.user_id,
      scope: row.scope,
      family_id: row.family_id,
    });
    return { kind: "ok", previous: row, next };
  });
}

export function revokeByHash(hash: string, reason: string): void {
  const now = Math.floor(Date.now() / 1000);
  db.prepare(
    `UPDATE refresh_tokens SET revoked_at = ?, revoked_reason = ? WHERE token_hash = ? AND revoked_at IS NULL`,
  ).run(now, reason, hash);
}

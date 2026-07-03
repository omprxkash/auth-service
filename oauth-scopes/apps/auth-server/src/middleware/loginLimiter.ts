import { db } from "../store/db.js";

const WINDOW_SECONDS = 15 * 60;
const MAX_FAILURES = 5;

export function recordAttempt(ip: string, username: string, success: boolean): void {
  db.prepare(
    `INSERT INTO login_attempts (ip, username, attempted_at, success) VALUES (?, ?, ?, ?)`,
  ).run(ip, username, Math.floor(Date.now() / 1000), success ? 1 : 0);
}

export function isLockedOut(ip: string, username: string): { locked: boolean; retryAfter: number } {
  const since = Math.floor(Date.now() / 1000) - WINDOW_SECONDS;
  const row = db
    .prepare(
      `SELECT COUNT(*) as n FROM login_attempts
       WHERE ip = ? AND username = ? AND success = 0 AND attempted_at >= ?`,
    )
    .get(ip, username, since) as { n: number };
  const failures = row.n;
  if (failures < MAX_FAILURES) return { locked: false, retryAfter: 0 };
  // Exponential backoff capped at the window.
  const backoff = Math.min(WINDOW_SECONDS, 2 ** (failures - MAX_FAILURES) * 5);
  return { locked: true, retryAfter: backoff };
}

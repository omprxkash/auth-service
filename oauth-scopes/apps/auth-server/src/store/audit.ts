import { db } from "./db.js";

export interface AuditEntry {
  event: string;
  subject?: string;
  detail?: string;
}

export function writeAudit(entry: AuditEntry): void {
  db.prepare(`INSERT INTO audit_log (ts, event, subject, detail) VALUES (?, ?, ?, ?)`).run(
    Math.floor(Date.now() / 1000),
    entry.event,
    entry.subject ?? null,
    entry.detail ?? null,
  );
}

import argon2 from "argon2";
import { v7 as uuidv7 } from "uuid";
import { db } from "./db.js";

interface UserRow {
  id: string;
  username: string;
  password_hash: string;
  created_at: string;
}

export async function createUser(username: string, password: string): Promise<string> {
  const id = uuidv7();
  const hash = await argon2.hash(password, { type: argon2.argon2id });
  db.prepare(
    `INSERT INTO users (id, username, password_hash, created_at) VALUES (?, ?, ?, ?)`,
  ).run(id, username, hash, new Date().toISOString());
  return id;
}

export function findUserByUsername(username: string): UserRow | undefined {
  return db.prepare(`SELECT * FROM users WHERE username = ?`).get(username) as UserRow | undefined;
}

export async function verifyPassword(user: UserRow, password: string): Promise<boolean> {
  return argon2.verify(user.password_hash, password);
}

export async function ensureSeedUser(): Promise<void> {
  if (findUserByUsername("alice")) return;
  await createUser("alice", "correct-horse-battery-staple");
}

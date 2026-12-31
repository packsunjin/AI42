import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { all, db, get } from "./db";
import type { User } from "./auth";

/* 내 AI(Claude Code 등)를 MCP로 연결할 때 쓰는 개인 토큰. DB에는 해시만 저장한다. */

const hash = (token: string) => createHash("sha256").update(token).digest("hex");

export function createToken(userId: number, name: string): string {
  const token = "ai42_" + randomBytes(24).toString("hex");
  db.prepare("INSERT INTO api_tokens (user_id, name, token_hash) VALUES (?, ?, ?)").run(userId, name, hash(token));
  return token;
}

export function listTokens(userId: number) {
  return all<{ id: number; name: string; created_at: string; last_used_at: string | null }>(
    "SELECT id, name, created_at, last_used_at FROM api_tokens WHERE user_id = ? ORDER BY id DESC",
    userId,
  );
}

export function deleteToken(userId: number, id: number) {
  db.prepare("DELETE FROM api_tokens WHERE id = ? AND user_id = ?").run(id, userId);
}

/** "Authorization: Bearer ai42_..." 헤더에서 사용자를 찾는다. */
export function userFromAuthHeader(header: string | null): User | null {
  const token = header?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (!token) return null;
  const row = get<User & { token_id: number }>(
    `SELECT u.id, u.email, u.name, u.career, t.id AS token_id FROM api_tokens t
     JOIN users u ON u.id = t.user_id WHERE t.token_hash = ?`,
    hash(token),
  );
  if (!row) return null;
  db.prepare("UPDATE api_tokens SET last_used_at = datetime('now') WHERE id = ?").run(row.token_id);
  return { id: row.id, email: row.email, name: row.name, career: row.career };
}

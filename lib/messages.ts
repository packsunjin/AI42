import "server-only";
import { all, get } from "./db";
import type { ChatMessage } from "./events";

const SELECT = `SELECT m.id, m.user_id, u.name AS user_name, m.body, m.via_ai, m.created_at
  FROM messages m JOIN users u ON u.id = m.user_id`;

export function recentMessages(teamId: number, limit = 100): ChatMessage[] {
  return all<ChatMessage>(`${SELECT} WHERE m.team_id = ? ORDER BY m.id DESC LIMIT ?`, teamId, limit).reverse();
}

export function messageById(id: number): ChatMessage {
  return get<ChatMessage>(`${SELECT} WHERE m.id = ?`, id)!;
}

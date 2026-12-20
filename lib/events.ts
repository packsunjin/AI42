import "server-only";
import { EventEmitter } from "node:events";

/**
 * In-process pub/sub for live team updates (chat, files, activity).
 * Works for a single server process; swap for Redis/Supabase Realtime when scaling out.
 */
export type TeamEvent =
  | { type: "message"; message: ChatMessage }
  | { type: "files" }
  | { type: "members" }
  | { type: "docs" } // 문서 목록이 바뀜
  | { type: "doc"; docId: number; update: string } // 문서 편집 (base64 Yjs 업데이트)
  | { type: "comments"; docId: number }
  | { type: "suggestions"; docId: number };

export type ChatMessage = {
  id: number;
  user_id: number;
  user_name: string;
  body: string;
  via_ai: number;
  created_at: string;
};

const g = globalThis as unknown as { __bus?: EventEmitter };
const bus = g.__bus ?? (g.__bus = new EventEmitter().setMaxListeners(0));

export function publish(teamId: number, event: TeamEvent) {
  bus.emit(`team:${teamId}`, event);
}

export function subscribe(teamId: number, fn: (e: TeamEvent) => void): () => void {
  bus.on(`team:${teamId}`, fn);
  return () => bus.off(`team:${teamId}`, fn);
}

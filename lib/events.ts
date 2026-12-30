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
  | { type: "suggestions"; docId: number }
  | { type: "deck"; docId: number; from: string } // 발표를 고침. from: 고친 화면
  | { type: "show"; docId: number; n: number; ms: number | null; from: string } // 발표를 넘김. ms: 시작한 지 얼마나
  | { type: "talk"; docId: number } // 발표 청중 질문이 바뀜 (lib/talkStore.ts)
  | { type: "presence"; users: PresenceUser[] } // 지금 접속한 사람들
  | { type: "meet"; by: number; set?: boolean } // 모일 시간이 바뀜 (lib/meet.ts). set: 정한 모임이 바뀜
  | { type: "meeting"; id: number; by: number; name: string; field: string }; // 회의록을 고침 (lib/meeting.ts)

export type PresenceUser = { id: number; name: string; docId: number | null };

export type ChatMessage = {
  id: number;
  user_id: number;
  user_name: string;
  body: string;
  via_ai: number;
  created_at: string;
  made?: TaskChip[]; // 이 채팅에서 뽑은 할 일
  did?: TaskChip[]; // 이 채팅으로 끝낸 할 일
};
export type TaskChip = { id: number; title: string; who: string | null; due: string | null };

const g = globalThis as unknown as { __bus?: EventEmitter };
const bus = g.__bus ?? (g.__bus = new EventEmitter().setMaxListeners(0));

export function publish(teamId: number, event: TeamEvent) {
  bus.emit(`team:${teamId}`, event);
}

/* ---- 접속 중인 사람 (같은 사람이 탭 여러 개를 열어도 한 명) ---- */
type Conn = { userId: number; name: string; docId: number | null };
const gp = globalThis as unknown as { __presence?: Map<number, Map<symbol, Conn>> };
const presence = gp.__presence ?? (gp.__presence = new Map());

function presenceList(teamId: number): PresenceUser[] {
  const byUser = new Map<number, PresenceUser>();
  for (const c of presence.get(teamId)?.values() ?? []) {
    const prev = byUser.get(c.userId);
    // 문서를 보고 있는 탭이 있으면 그 문서를 보여준다
    if (!prev || (prev.docId === null && c.docId !== null)) byUser.set(c.userId, { id: c.userId, name: c.name, docId: c.docId });
  }
  return [...byUser.values()];
}

/** 접속을 기록하고 모두에게 알린다. 돌려받은 함수를 부르면 접속 해제. */
export function join(teamId: number, conn: Conn): () => void {
  const key = Symbol();
  if (!presence.has(teamId)) presence.set(teamId, new Map());
  presence.get(teamId)!.set(key, conn);
  publish(teamId, { type: "presence", users: presenceList(teamId) });
  return () => {
    presence.get(teamId)?.delete(key);
    publish(teamId, { type: "presence", users: presenceList(teamId) });
  };
}

export function subscribe(teamId: number, fn: (e: TeamEvent) => void): () => void {
  bus.on(`team:${teamId}`, fn);
  return () => bus.off(`team:${teamId}`, fn);
}

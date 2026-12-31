import "server-only";
import { all, get } from "./db";
import type { ChatMessage, TaskChip } from "./events";

const SELECT = `SELECT m.id, m.user_id, u.name AS user_name, m.body, m.via_ai, m.created_at
  FROM messages m JOIN users u ON u.id = m.user_id`;

/** 채팅에서 뽑은 할 일과 끝낸 할 일을 붙인다 (채팅 아래 작은 줄) */
function withTasks(ms: ChatMessage[]): ChatMessage[] {
  if (!ms.length) return ms;
  const ids = ms.map((m) => m.id);
  const q = ids.map(() => "?").join(",");
  const rows = all<TaskChip & { msg_id: number | null; done_msg: number | null }>(
    `SELECT t.id, t.title, u.name AS who, t.due, t.msg_id, t.done_msg FROM tasks t LEFT JOIN users u ON u.id = t.assignee_id
     WHERE t.msg_id IN (${q}) OR t.done_msg IN (${q}) ORDER BY t.id`,
    ...ids, ...ids,
  );
  if (!rows.length) return ms;
  const chip = ({ id, title, who, due }: TaskChip) => ({ id, title, who, due });
  return ms.map((m) => {
    const made = rows.filter((r) => r.msg_id === m.id).map(chip);
    const did = rows.filter((r) => r.done_msg === m.id).map(chip);
    return made.length || did.length ? { ...m, made, did } : m;
  });
}

export function recentMessages(teamId: number, limit = 100): ChatMessage[] {
  return withTasks(all<ChatMessage>(`${SELECT} WHERE m.team_id = ? ORDER BY m.id DESC LIMIT ?`, teamId, limit).reverse());
}

export function messageById(id: number): ChatMessage {
  return withTasks([get<ChatMessage>(`${SELECT} WHERE m.id = ?`, id)!])[0];
}

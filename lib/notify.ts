import "server-only";
import { all, db, get } from "./db";
import { quoted } from "./josa";

/*
 * 알림: @이름으로 불렸을 때, 선생님 피드백, 내 문서에 달린 댓글, 내게 맡겨진 할 일, 마감 임박/지남,
 * 모둠에 새 사람이 들어옴, AI 제안이 기다림. 알림은 사람마다 따로 저장하고 읽으면 read_at 을 채운다.
 */
export type Notice = {
  id: number;
  kind: string;
  body: string;
  link: string;
  team_name: string | null;
  read_at: string | null;
  created_at: string;
};

export const NOTICE_LABEL: Record<string, string> = {
  mention: "나를 불렀어요",
  feedback: "선생님 피드백",
  comment: "새 댓글",
  task: "할 일",
  due: "마감",
  join: "새 모둠원",
  suggest: "AI 제안",
  login: "로그인",
};

/** 같은 dedup 키는 한 번만 들어간다 (마감 알림처럼 여러 번 계산되는 것). */
export function notify(userIds: Iterable<number>, teamId: number | null, kind: string, body: string, link: string, dedup?: string) {
  const ins = db.prepare(
    "INSERT OR IGNORE INTO notifications (user_id, team_id, kind, body, link, dedup) VALUES (?, ?, ?, ?, ?, ?)",
  );
  for (const id of new Set(userIds)) ins.run(id, teamId, kind, body.slice(0, 200), link, dedup ? `${id}:${dedup}` : null);
}

const short = (s: string, n = 60) => {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > n ? t.slice(0, n) + "…" : t;
};

type Mem = { id: number; name: string; role: string };
const members = (teamId: number) =>
  all<Mem>("SELECT u.id, u.name, m.role FROM team_members m JOIN users u ON u.id = m.user_id WHERE m.team_id = ?", teamId);

/** 글 속 @이름 을 찾아 그 모둠원 id 를 돌려준다. @모두 는 모둠원 전체(선생님 빼고). */
export function mentioned(teamId: number, text: string, fromId: number): number[] {
  if (!text.includes("@")) return [];
  const ms = members(teamId);
  const all_ = /@(모두|전체|all)(?![\p{L}\p{N}])/iu.test(text);
  // 긴 이름부터 찾고 지운다: "@김민수"가 "김민"까지 부르지 않게
  let rest = text;
  const hit = new Set<number>();
  for (const m of [...ms].sort((a, b) => b.name.length - a.name.length)) {
    if (rest.includes("@" + m.name)) {
      hit.add(m.id);
      rest = rest.split("@" + m.name).join(" ");
    }
  }
  return ms.filter((m) => m.id !== fromId && (hit.has(m.id) || (all_ && m.role !== "teacher"))).map((m) => m.id);
}

const nameOf = (id: number) => get<{ name: string }>("SELECT name FROM users WHERE id = ?", id)?.name ?? "누군가";

export function onChat(teamId: number, fromId: number, body: string, viaAi: boolean) {
  const who = nameOf(fromId) + (viaAi ? "의 AI" : "");
  notify(mentioned(teamId, body, fromId), teamId, "mention", `${who}: ${short(body)}`, `/teams/${teamId}#chat`);
}

export function onComment(doc: { id: number; team_id: number; title: string; creator_id: number }, fromId: number, body: string, viaAi: boolean) {
  const ms = members(doc.team_id);
  const from = ms.find((m) => m.id === fromId);
  const who = (from?.name ?? "누군가") + (viaAi ? "의 AI" : "");
  const link = `/docs/${doc.id}#comments`;
  const done = new Set<number>([fromId]);
  const send = (ids: number[], kind: string, text: string) => {
    const left = ids.filter((id) => !done.has(id));
    left.forEach((id) => done.add(id));
    notify(left, doc.team_id, kind, text, link);
  };
  if (from?.role === "teacher")
    send(ms.filter((m) => m.role !== "teacher").map((m) => m.id), "feedback", `${who} 선생님이 "${doc.title}"에 피드백을 남겼어요: ${short(body)}`);
  send(mentioned(doc.team_id, body, fromId), "mention", `${who}님이 "${doc.title}" 댓글에서 나를 불렀어요: ${short(body)}`);
  send([doc.creator_id], "comment", `${who}님이 내 문서 "${doc.title}"에 댓글을 달았어요: ${short(body)}`);
}

export function onSuggestion(doc: { id: number; team_id: number; title: string; creator_id: number }, fromId: number) {
  if (doc.creator_id === fromId) return;
  notify([doc.creator_id], doc.team_id, "suggest", `${nameOf(fromId)}의 AI가 "${doc.title}"에 수정을 제안했어요. 수락해야 글에 들어가요.`, `/docs/${doc.id}#suggestions`);
}

export function onTaskAssigned(teamId: number, fromId: number, assigneeId: number | null, title: string, due: string | null) {
  if (!assigneeId || assigneeId === fromId) return;
  notify([assigneeId], teamId, "task", `${nameOf(fromId)}님이 할 일 ${quoted(title, "을")} 맡겼어요${due ? ` (마감 ${due})` : ""}.`, `/teams/${teamId}#tasks`);
}

/** 앱 밖에서 한 일을 적으면 다른 모둠원에게 확인을 부탁한다 */
export function onDeed(teamId: number, fromId: number, title: string) {
  const others = members(teamId).filter((m) => m.role !== "teacher" && m.id !== fromId).map((m) => m.id);
  notify(others, teamId, "task", `${nameOf(fromId)}님이 ${quoted(title, "을")} 했다고 적었어요. 맞으면 확인해 주세요.`, `/teams/${teamId}/contrib#did`);
}

export function onJoin(teamId: number, userId: number, role: string) {
  const t = get<{ owner_id: number; name: string }>("SELECT owner_id, name FROM teams WHERE id = ?", teamId);
  if (!t || t.owner_id === userId) return;
  notify([t.owner_id], teamId, "join", `${nameOf(userId)}${role === "teacher" ? " 선생님" : "님"}이 "${t.name}"에 들어왔어요.`, `/teams/${teamId}`);
}

export const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Seoul" });

/** 내게 맡겨진 안 끝난 할 일 중 마감이 내일·오늘·지난 것과, 내일·오늘 내는 문서를 알림으로 만든다 (단계마다 한 번). */
export function dueReminders(userId: number) {
  const t0 = today();
  const tasks = all<{ id: number; team_id: number; title: string; due: string; team_name: string }>(
    `SELECT t.id, t.team_id, t.title, t.due, m.name team_name FROM tasks t JOIN teams m ON m.id = t.team_id
     WHERE t.assignee_id = ? AND t.done = 0 AND t.due IS NOT NULL AND t.due <= date(?, '+1 day')`,
    userId,
    t0,
  );
  for (const t of tasks) {
    const [stage, text] =
      t.due < t0 ? ["late", `마감이 지났어요: "${t.title}" (${t.due})`] : t.due === t0 ? ["today", `오늘 마감: "${t.title}"`] : ["soon", `내일 마감: "${t.title}"`];
    notify([userId], t.team_id, "due", text, `/teams/${t.team_id}#tasks`, `due:${t.id}:${t.due}:${stage}`);
  }
  const docs = all<{ id: number; team_id: number; title: string; due: string }>(
    `SELECT d.id, d.team_id, d.title, d.due FROM docs d JOIN team_members m ON m.team_id = d.team_id AND m.user_id = ? AND m.role != 'teacher'
     WHERE d.deleted_at IS NULL AND d.due BETWEEN ? AND date(?, '+1 day')`,
    userId,
    t0,
    t0,
  );
  for (const d of docs)
    notify([userId], d.team_id, "due", `${d.due === t0 ? "오늘" : "내일"} 내는 날: "${d.title}"`, `/docs/${d.id}`, `doc:${d.id}:${d.due}:${d.due === t0 ? "today" : "soon"}`);
}

export function unreadCount(userId: number): number {
  dueReminders(userId);
  return get<{ n: number }>("SELECT COUNT(*) n FROM notifications WHERE user_id = ? AND read_at IS NULL", userId)!.n;
}

export function listNotices(userId: number, limit = 100): Notice[] {
  dueReminders(userId);
  return all<Notice>(
    `SELECT n.id, n.kind, n.body, n.link, t.name team_name, n.read_at, n.created_at FROM notifications n
     LEFT JOIN teams t ON t.id = n.team_id WHERE n.user_id = ? ORDER BY n.id DESC LIMIT ?`,
    userId,
    limit,
  );
}

/** 읽음 표시. id 가 없으면 전부. 알림이 가리키는 주소를 돌려준다. */
export function markRead(userId: number, id?: number): string | null {
  if (id === undefined) {
    db.prepare("UPDATE notifications SET read_at = datetime('now') WHERE user_id = ? AND read_at IS NULL").run(userId);
    return null;
  }
  const n = get<{ link: string }>("SELECT link FROM notifications WHERE id = ? AND user_id = ?", id, userId);
  if (!n) return null;
  db.prepare("UPDATE notifications SET read_at = COALESCE(read_at, datetime('now')) WHERE id = ?").run(id);
  return n.link;
}

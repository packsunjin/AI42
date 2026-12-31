import "server-only";
import { all, db, get } from "./db";
import { quoted } from "./josa";
import { pushTo, pushUsers } from "./push";
import { daysTo } from "./tasks";
import { hoursLabel } from "./when";

/*
 * 알림: @이름으로 불렸을 때, 선생님 피드백, 내 문서에 달린 댓글, 내게 맡겨진 할 일, 마감 임박/지남,
 * 모둠에 새 사람이 들어옴, AI 제안이 기다림. 알림은 사람마다 따로 저장하고 읽으면 read_at 을 채운다.
 * 폰 알림을 켠 사람에게는 폰으로도 보낸다 (lib/push.ts).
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
  poke: "콕 찌르기",
  peer: "서로 평가",
  meet: "모일 시간",
  pass: "모둠 패스",
};

/** 같은 dedup 키는 한 번만 들어간다 (마감 알림처럼 여러 번 계산되는 것). push: 폰으로도 보낸다. 새로 넣은 수를 돌려준다 */
export function notify(userIds: Iterable<number>, teamId: number | null, kind: string, body: string, link: string, dedup?: string, push = true) {
  let n = 0;
  const ins = db.prepare(
    "INSERT OR IGNORE INTO notifications (user_id, team_id, kind, body, link, dedup) VALUES (?, ?, ?, ?, ?, ?)",
  );
  const team = teamId ? get<{ name: string }>("SELECT name FROM teams WHERE id = ?", teamId)?.name : null;
  const title = (team ? `${team}: ` : "") + (NOTICE_LABEL[kind] ?? "알림");
  for (const id of new Set(userIds)) {
    const r = ins.run(id, teamId, kind, body.slice(0, 200), link, dedup ? `${id}:${dedup}` : null);
    if (!r.changes) continue;
    n++;
    // 같은 곳(문서 댓글 등)의 알림은 폰에서 하나로 바꿔 보인다
    if (push) void pushTo(id, { title, body: body.slice(0, 200), url: `/notifications/${r.lastInsertRowid}`, tag: link });
  }
  return n;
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

/** skip: 같은 채팅으로 할 일 알림을 이미 받은 사람 (lib/collab.ts) */
export function onChat(teamId: number, fromId: number, body: string, viaAi: boolean, skip: number[] = []) {
  const who = nameOf(fromId) + (viaAi ? "의 AI" : "");
  notify(mentioned(teamId, body, fromId).filter((id) => !skip.includes(id)), teamId, "mention", `${who}: ${short(body)}`, `/teams/${teamId}#chat`);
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

/** 콕 찌르기: 그 모둠원이 맡은 안 끝난 일과 가까운 내는 날을 넣어 알린다. 같은 사람에게 하루 한 번. 못 보내면 그 까닭 */
export function poke(teamId: number, fromId: number, toId: number): string | null {
  const ms = members(teamId);
  const from = ms.find((m) => m.id === fromId);
  const to = ms.find((m) => m.id === toId);
  if (!from || !to || from.role === "teacher" || to.role === "teacher" || fromId === toId) return "콕 찌를 수 없는 사람이에요.";
  const tasks = all<{ title: string; due: string | null }>(
    "SELECT title, due FROM tasks WHERE team_id = ? AND assignee_id = ? AND done = 0 ORDER BY due IS NULL, due, id LIMIT 2",
    teamId,
    toId,
  );
  const doc = get<{ id: number; title: string; due: string }>(
    "SELECT id, title, due FROM docs WHERE team_id = ? AND deleted_at IS NULL AND due >= ? ORDER BY due, id LIMIT 1",
    teamId,
    today(),
  );
  const left = (due: string) => {
    const n = daysTo(due);
    return n === 0 ? "오늘 마감" : n === 1 ? "내일 마감" : n > 0 ? `마감 ${n}일 남음` : `마감 ${-n}일 지남`;
  };
  const what = tasks.length
    ? `맡은 일 ${tasks.map((t) => `"${t.title}"${t.due ? `(${left(t.due)})` : ""}`).join(", ")}, 같이 끝내요!`
    : doc
      ? `"${doc.title}" ${daysTo(doc.due) ? `내는 날까지 ${daysTo(doc.due)}일 남았어요` : "오늘 내요"}. 같이 써요!`
      : "우리 모둠 글에 같이 들어와요!";
  const link = tasks.length ? `/teams/${teamId}#tasks` : doc ? `/docs/${doc.id}` : `/teams/${teamId}`;
  const sent = notify([toId], teamId, "poke", `${from.name}님이 콕 찔렀어요. ${what}`, link, `poke:${fromId}:${today()}`);
  return sent ? null : "오늘은 이미 콕 찔렀어요. 내일 다시 할 수 있어요.";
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
/** 지금 한국 시각의 시 (0~23) */
export const kstHour = () => Number(new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Seoul", hour: "numeric", hourCycle: "h23" }).format(new Date()));

/** 내게 맡겨진 안 끝난 할 일 중 마감이 내일·오늘·지난 것과, 내일·오늘 내는 문서를 알림으로 만든다 (단계마다 한 번).
 *  push: 폰으로도 보낸다. 글자리를 보고 있는 사람에게 셀 때는 보내지 않는다 */
export function dueReminders(userId: number, push = false) {
  const t0 = today();
  const tasks = all<{ id: number; team_id: number; title: string; due: string; team_name: string }>(
    `SELECT t.id, t.team_id, t.title, t.due, m.name team_name FROM tasks t JOIN teams m ON m.id = t.team_id
     WHERE t.assignee_id = ? AND t.done = 0 AND m.archived_at IS NULL AND t.due IS NOT NULL AND t.due <= date(?, '+1 day')`,
    userId,
    t0,
  );
  for (const t of tasks) {
    const [stage, text] =
      t.due < t0 ? ["late", `마감이 지났어요: "${t.title}" (${t.due})`] : t.due === t0 ? ["today", `오늘 마감: "${t.title}"`] : ["soon", `내일 마감: "${t.title}"`];
    notify([userId], t.team_id, "due", text, `/teams/${t.team_id}#tasks`, `due:${t.id}:${t.due}:${stage}`, push);
  }
  const docs = all<{ id: number; team_id: number; title: string; due: string }>(
    `SELECT d.id, d.team_id, d.title, d.due FROM docs d JOIN team_members m ON m.team_id = d.team_id AND m.user_id = ? AND m.role != 'teacher' AND m.team_id NOT IN (SELECT id FROM teams WHERE archived_at IS NOT NULL)
     WHERE d.deleted_at IS NULL AND d.due BETWEEN ? AND date(?, '+1 day')`,
    userId,
    t0,
    t0,
  );
  for (const d of docs)
    notify([userId], d.team_id, "due", `${d.due === t0 ? "오늘" : "내일"} 내는 날: "${d.title}"`, `/docs/${d.id}`, `doc:${d.id}:${d.due}:${d.due === t0 ? "today" : "soon"}`, push);
  // 정한 모임 (lib/meet.ts): 전날과 그날. 이미 끝난 모임은 알리지 않는다
  const meets = all<{ id: number; team_id: number; day: string; from_h: number; to_h: number; place: string }>(
    `SELECT e.id, e.team_id, e.day, e.from_h, e.to_h, e.place FROM meets e JOIN team_members m ON m.team_id = e.team_id AND m.user_id = ? AND m.role != 'teacher' AND m.team_id NOT IN (SELECT id FROM teams WHERE archived_at IS NOT NULL)
     WHERE e.day BETWEEN ? AND date(?, '+1 day')`,
    userId,
    t0,
    t0,
  );
  const hour = kstHour();
  for (const e of meets) {
    if (e.day === t0 && e.to_h <= hour) continue;
    const when = e.day === t0 ? "today" : "soon";
    notify([userId], e.team_id, "meet", `${when === "today" ? "오늘" : "내일"} ${hoursLabel(e.from_h, e.to_h)}에 모여요${e.place ? ` (${e.place})` : ""}`, `/teams/${e.team_id}/meet`, `meet:${e.id}:${when}`, push);
  }
}

/** 폰 알림을 켠 사람들의 마감 알림을 미리 만들어 폰으로 보낸다. 아침 7시~밤 10시(한국 시간)에 10분에 한 번.
 *  따로 도는 시계 대신 누가 글자리를 쓰는 동안 부른다 (무료 서버는 아무도 안 쓰면 잠든다) */
let dueAt = 0;
export function dueJob() {
  const hour = Number(new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Seoul", hour: "numeric", hourCycle: "h23" }).format(new Date()));
  const test = !!process.env.PUSH_TEST_ORIGIN; // 시험할 때는 시간과 상관없이 바로
  if (!test && (Date.now() - dueAt < 600_000 || hour < 7 || hour >= 22)) return;
  dueAt = Date.now();
  for (const id of pushUsers()) dueReminders(id, true);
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

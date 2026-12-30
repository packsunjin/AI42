import "server-only";
import { all, db, get, logActivity } from "./db";
import { publish } from "./events";
import { messageById } from "./messages";
import { applyReplace, docText, locate, type DocRow } from "./docs";
import { toB64 } from "./b64";
import { trackComment } from "./feedbackTrack";
import { onChat, onComment, onSuggestion, onTaskAssigned, today } from "./notify";
import { doneIn, overlap, tasksIn } from "./chatTask";

/** 채팅에서 할 일 넣기·끝내기. told: 할 일을 맡았다고 알림을 받은 사람 (같은 채팅의 @부름 알림은 안 보낸다) */
function tasksFromChat(teamId: number, userId: number, body: string, msgId: number): { changed: boolean; told: number[] } {
  const crew = all<{ id: number; name: string }>(
    "SELECT u.id, u.name FROM team_members m JOIN users u ON u.id = m.user_id WHERE m.team_id = ? AND m.role != 'teacher'", teamId,
  );
  const told: number[] = [];
  if (!crew.some((c) => c.id === userId)) return { changed: false, told }; // 선생님 말은 빼고
  let changed = false;
  for (const t of tasksIn(body, userId, crew, today())) {
    if (get("SELECT 1 FROM tasks WHERE team_id = ? AND done = 0 AND title = ?", teamId, t.title)) continue; // 이미 있는 일
    db.prepare("INSERT INTO tasks (team_id, title, assignee_id, due, created_by, msg_id) VALUES (?, ?, ?, ?, ?, ?)").run(teamId, t.title, t.who, t.due, userId, msgId);
    logActivity(teamId, userId, "task.add", t.title);
    onTaskAssigned(teamId, userId, t.who, t.title, t.due);
    if (t.who && t.who !== userId) told.push(t.who);
    changed = true;
  }
  const said = doneIn(body);
  if (said) {
    // 내 일이나 맡은 사람이 없는 일 가운데, 말에 이름이 나온 것. 없으면 "다 했어!"처럼 짧고 내 일이 하나뿐일 때 그것
    const open = all<{ id: number; title: string; assignee_id: number | null }>(
      "SELECT id, title, assignee_id FROM tasks WHERE team_id = ? AND done = 0 AND msg_id IS NOT ? AND (assignee_id = ? OR assignee_id IS NULL) ORDER BY id",
      teamId, msgId, userId,
    );
    const best = open.map((t) => ({ t, n: overlap(t.title, said.text) + (t.assignee_id === userId ? 0.5 : 0) })).sort((a, b) => b.n - a.n)[0];
    const mine = open.filter((t) => t.assignee_id === userId);
    const hit = best && best.n >= 1 ? best.t : said.strong && mine.length === 1 && said.text.length <= 12 ? mine[0] : null;
    if (hit) {
      db.prepare("UPDATE tasks SET done = 1, done_by = ?, done_at = datetime('now'), done_msg = ? WHERE id = ?").run(userId, msgId, hit.id);
      logActivity(teamId, userId, "task.done", hit.title);
      changed = true;
    }
  }
  return { changed, told };
}

/*
 * 사람(브라우저)과 AI(MCP) 둘 다 쓰는 팀 작업들.
 * viaAi = true 면 "○○의 AI"가 한 것으로 표시된다. 실패하면 에러 문장(string)을 돌려준다.
 */

export function postMessage(teamId: number, userId: number, body: string, viaAi: boolean) {
  body = body.trim();
  if (!body || body.length > 2000) return "메시지는 1~2000자로 써 주세요.";
  const { lastInsertRowid } = db
    .prepare("INSERT INTO messages (team_id, user_id, body, via_ai) VALUES (?, ?, ?, ?)")
    .run(teamId, userId, body, viaAi ? 1 : 0);
  const t = viaAi ? { changed: false, told: [] } : tasksFromChat(teamId, userId, body, Number(lastInsertRowid));
  if (t.changed) publish(teamId, { type: "docs" });
  const message = messageById(Number(lastInsertRowid));
  publish(teamId, { type: "message", message });
  onChat(teamId, userId, body, viaAi, t.told);
  return message;
}

export function addComment(doc: DocRow, userId: number, body: string, quote: string, viaAi: boolean) {
  body = body.trim();
  if (!body || body.length > 2000) return "댓글은 1~2000자로 써 주세요.";
  const { lastInsertRowid } = db.prepare("INSERT INTO comments (doc_id, user_id, quote, body, via_ai) VALUES (?, ?, ?, ?, ?)").run(
    doc.id,
    userId,
    quote.slice(0, 300),
    body,
    viaAi ? 1 : 0,
  );
  if (!viaAi) trackComment(doc.id, Number(lastInsertRowid), quote.slice(0, 300));
  const teacher = get("SELECT 1 FROM team_members WHERE team_id = ? AND user_id = ? AND role = 'teacher'", doc.team_id, userId);
  logActivity(doc.team_id, userId, viaAi ? "ai.comment" : teacher ? "teacher.comment" : "comment", doc.title);
  publish(doc.team_id, { type: "comments", docId: doc.id });
  onComment(doc, userId, body, viaAi);
  return { ok: true };
}

export type Suggestion = {
  id: number;
  user_id: number;
  user_name: string;
  find: string;
  replace: string;
  reason: string;
  status: string;
  decider_name: string | null;
  created_at: string;
};

export function listSuggestions(docId: number): Suggestion[] {
  return all<Suggestion>(
    `SELECT s.id, s.user_id, u.name AS user_name, s.find, s.replace, s.reason, s.status,
            d.name AS decider_name, s.created_at
     FROM suggestions s JOIN users u ON u.id = s.user_id LEFT JOIN users d ON d.id = s.decided_by
     WHERE s.doc_id = ? ORDER BY s.status = 'pending' DESC, s.id DESC LIMIT 50`,
    docId,
  );
}

/** AI의 수정 제안을 올린다. 문서에 바로 들어가지 않고, 사람이 수락해야 들어간다. */
/** via: 어떤 길로 온 AI인지 ("글자리 AI", "내 Claude 키", "MCP 연결 AI"). request: 학생이 AI에게 부탁한 말 */
export function addSuggestion(
  doc: DocRow,
  userId: number,
  find: string,
  replace: string,
  reason: string,
  meta: { request?: string; via?: string; quiet?: boolean } = {},
) {
  if (find.length > 5000 || replace.length > 5000) return "제안은 5000자까지 할 수 있어요.";
  if (find === replace) return "바꿀 글과 새 글이 같아요.";
  const at = locate(docText(doc.id), find);
  if (typeof at === "string") return at;
  const { lastInsertRowid } = db
    .prepare("INSERT INTO suggestions (doc_id, user_id, find, replace, reason, request, via) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .run(doc.id, userId, find, replace, reason.slice(0, 500), (meta.request ?? "").slice(0, 2000), (meta.via ?? "").slice(0, 40));
  logActivity(doc.team_id, userId, "ai.suggest", doc.title);
  if (!meta.quiet) onSuggestion(doc, userId);
  publish(doc.team_id, { type: "suggestions", docId: doc.id });
  return { id: Number(lastInsertRowid) };
}

/** 사람이 제안을 수락/거절한다. 수락하면 문서에 반영되고, 글자 수는 제안한 사람의 "AI 몫"으로 기록된다. */
export function decideSuggestion(doc: DocRow, id: number, deciderId: number, accept: boolean) {
  const s = get<{ user_id: number; find: string; replace: string; status: string }>(
    "SELECT user_id, find, replace, status FROM suggestions WHERE id = ? AND doc_id = ?",
    id,
    doc.id,
  );
  if (!s) return "제안을 찾을 수 없어요.";
  if (s.status !== "pending") return "이미 처리된 제안이에요.";
  if (accept) {
    const update = applyReplace(doc.id, s.user_id, true, s.find, s.replace);
    if (typeof update === "string") return update;
    publish(doc.team_id, { type: "doc", docId: doc.id, update: toB64(update) });
  }
  db.prepare("UPDATE suggestions SET status = ?, decided_by = ? WHERE id = ?").run(
    accept ? "accepted" : "rejected",
    deciderId,
    id,
  );
  publish(doc.team_id, { type: "suggestions", docId: doc.id });
  return { ok: true };
}

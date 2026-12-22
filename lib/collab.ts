import "server-only";
import { all, db, get, logActivity } from "./db";
import { publish } from "./events";
import { messageById } from "./messages";
import { applyReplace, docText, locate, type DocRow } from "./docs";
import { toB64 } from "./b64";
import { onChat, onComment, onSuggestion } from "./notify";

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
  const message = messageById(Number(lastInsertRowid));
  publish(teamId, { type: "message", message });
  onChat(teamId, userId, body, viaAi);
  return message;
}

export function addComment(doc: DocRow, userId: number, body: string, quote: string, viaAi: boolean) {
  body = body.trim();
  if (!body || body.length > 2000) return "댓글은 1~2000자로 써 주세요.";
  db.prepare("INSERT INTO comments (doc_id, user_id, quote, body, via_ai) VALUES (?, ?, ?, ?, ?)").run(
    doc.id,
    userId,
    quote.slice(0, 300),
    body,
    viaAi ? 1 : 0,
  );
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

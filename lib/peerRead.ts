import "server-only";
import { all, db, get, logActivity } from "./db";
import { authorship, type DocRow } from "./docs";
import { headingLines, sharesOf, writersOf } from "./docView";
import { publish } from "./events";
import { trackComment } from "./feedbackTrack";
import { mentioned, notify } from "./notify";
import { listMembers } from "./teams";
import { PEER_KINDS, type PeerKind } from "./peerKinds";

/*
 * 친구 읽기: 모둠원이 남의 보고서를 칸마다 읽고, 질문·근거 요청·칭찬을 댓글로 남긴다.
 * 댓글은 보통 문서 댓글(comments)로 들어가고, 그 칸을 쓴 사람에게 알림이 간다.
 * 다 읽으면 "친구 보고서 n칸 읽고 의견"이 끝낸 할 일(한 일)로 남는다.
 */

db.exec(`CREATE TABLE IF NOT EXISTS peer_reads (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  doc_id     INTEGER NOT NULL,
  user_id    INTEGER NOT NULL,
  section    TEXT NOT NULL,
  kind       TEXT NOT NULL,
  body       TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
)`);
db.exec("CREATE INDEX IF NOT EXISTS peer_reads_doc ON peer_reads(doc_id, user_id)");
db.exec(`CREATE TABLE IF NOT EXISTS peer_read_done (
  doc_id  INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  task_id INTEGER NOT NULL,
  PRIMARY KEY (doc_id, user_id)
)`);

export { PEER_KINDS, type PeerKind };

export type PeerSection = { title: string; body: string; writers: { id: number; name: string }[] };
export type PeerNote = { id: number; section: string; kind: PeerKind; body: string };

/** 글이 있는 칸만, 차례대로. 소제목이 없는 글은 통째로 한 칸 */
export function peerSections(docId: number): PeerSection[] {
  const runs = authorship(docId);
  const text = runs.map((r) => r.text).join("");
  const heads = headingLines(text);
  const shares = sharesOf(runs);
  const names = new Map<number, string>();
  const out: { title: string; lines: string[] }[] = heads.size ? [] : [{ title: "", lines: [] }];
  text.split("\n").forEach((line, i) => {
    if (heads.has(i)) out.push({ title: line.trim().replace(/^#{1,3}\s/, ""), lines: [] });
    else if (out.length) out[out.length - 1].lines.push(line);
  });
  const doc = get<{ team_id: number }>("SELECT team_id FROM docs WHERE id = ?", docId);
  if (doc) for (const m of listMembers(doc.team_id)) names.set(m.id, m.name);
  return out
    .map((s, i) => ({
      title: s.title || "본문",
      body: s.lines.join("\n").replace(/^\n+|\s+$/g, ""),
      writers: (shares[i] ? writersOf(shares[i]).ids : []).filter((id) => names.has(id)).map((id) => ({ id, name: names.get(id)! })),
    }))
    .filter((s) => s.body.replace(/\s/g, "").length > 0);
}

export const peerNotes = (docId: number, userId: number) =>
  all<PeerNote>("SELECT id, section, kind, body FROM peer_reads WHERE doc_id = ? AND user_id = ? ORDER BY id", docId, userId);

const short = (s: string, n = 60) => {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > n ? t.slice(0, n) + "…" : t;
};

/** 칸 하나에 의견을 남긴다: 문서 댓글로 넣고, 그 칸을 쓴 사람(과 문서를 만든 사람)에게 알린다 */
export function addPeerNote(doc: DocRow, userId: number, index: number, title: string, kind: PeerKind, body: string): PeerNote | string {
  body = body.trim();
  if (!body || body.length > 500) return "의견은 1~500자로 써 주세요.";
  if (!(kind in PEER_KINDS)) return "의견 종류를 골라 주세요.";
  const secs = peerSections(doc.id);
  const sec = secs[index]?.title === title ? secs[index] : secs.find((s) => s.title === title);
  if (!sec) return "그 칸을 찾지 못했어요. 새로 열어 주세요.";
  const label = PEER_KINDS[kind].label;
  const cm = db.prepare("INSERT INTO comments (doc_id, user_id, quote, body, via_ai) VALUES (?, ?, ?, ?, 0)").run(doc.id, userId, sec.title.slice(0, 300), `[${label}] ${body}`);
  trackComment(doc.id, Number(cm.lastInsertRowid), sec.title.slice(0, 300));
  const r = db.prepare("INSERT INTO peer_reads (doc_id, user_id, section, kind, body) VALUES (?, ?, ?, ?, ?)").run(doc.id, userId, sec.title, kind, body);
  logActivity(doc.team_id, userId, "comment", doc.title);
  publish(doc.team_id, { type: "comments", docId: doc.id });

  const who = get<{ name: string }>("SELECT name FROM users WHERE id = ?", userId)?.name ?? "누군가";
  const link = `/docs/${doc.id}#comments`;
  const done = new Set<number>([userId]);
  const send = (ids: number[], kindOf: string, text: string) => {
    const left = ids.filter((id) => !done.has(id));
    left.forEach((id) => done.add(id));
    if (left.length) notify(left, doc.team_id, kindOf, text, link);
  };
  send(sec.writers.map((w) => w.id), "comment", `${who}님이 "${doc.title}"의 내 칸 "${short(sec.title, 30)}"을 읽고 ${label}: ${short(body)}`);
  send(mentioned(doc.team_id, body, userId), "mention", `${who}님이 "${doc.title}" 댓글에서 나를 불렀어요: ${short(body)}`);
  send([doc.creator_id], "comment", `${who}님이 내 문서 "${doc.title}"의 "${short(sec.title, 30)}" 칸에 ${label}: ${short(body)}`);
  return { id: Number(r.lastInsertRowid), section: sec.title, kind, body };
}

/** 다 읽음: 한 일(끝낸 할 일)로 남긴다. 다시 읽으면 같은 줄을 고친다 */
export function finishPeerRead(doc: DocRow, userId: number, read: number): string {
  const notes = peerNotes(doc.id, userId);
  const noted = new Set(notes.map((n) => n.section)).size;
  const n = Math.max(read, noted);
  const title = `친구 보고서 ${n}칸 읽고 의견 ${notes.length}개 (${doc.title})`.slice(0, 100);
  const had = get<{ task_id: number }>(
    "SELECT p.task_id FROM peer_read_done p JOIN tasks t ON t.id = p.task_id WHERE p.doc_id = ? AND p.user_id = ?",
    doc.id,
    userId,
  );
  if (had) db.prepare("UPDATE tasks SET title = ?, done_at = datetime('now') WHERE id = ?").run(title, had.task_id);
  else {
    const t = db
      .prepare("INSERT INTO tasks (team_id, title, assignee_id, created_by, done, done_by, done_at) VALUES (?, ?, ?, ?, 1, ?, datetime('now'))")
      .run(doc.team_id, title, userId, userId, userId);
    db.prepare("INSERT OR REPLACE INTO peer_read_done (doc_id, user_id, task_id) VALUES (?, ?, ?)").run(doc.id, userId, Number(t.lastInsertRowid));
    logActivity(doc.team_id, userId, "task.done", title);
  }
  publish(doc.team_id, { type: "docs" });
  return title;
}

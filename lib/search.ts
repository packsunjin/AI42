import "server-only";
import { all } from "./db";
import { peekText } from "./docs";
import { withoutMarkers } from "./blocks";

/*
 * 찾기: 내가 들어가 있는 모둠의 문서(제목, 글), 할 일, 채팅, 댓글, 올린 자료 이름에서 찾는다.
 * 다른 모둠 것과 지운 문서는 나오지 않는다.
 */
export type Hit = { kind: string; title: string; text: string; link: string; team: string };
export const KINDS = ["문서", "할 일", "채팅", "댓글", "자료"] as const;

const MAX = 30; // 종류마다
const like = (q: string) => `%${q.replace(/[\\%_]/g, (c) => "\\" + c)}%`;
const flat = (s: string) => s.replace(/\s+/g, " ").trim();

/** 찾은 곳 앞뒤 글만 (길면 … 으로 줄인다) */
export function around(text: string, q: string, n = 50) {
  const t = flat(text);
  const i = t.toLowerCase().indexOf(q.toLowerCase());
  if (i < 0) return t.length > n * 2 ? t.slice(0, n * 2) + "…" : t;
  const from = Math.max(0, i - n);
  const to = Math.min(t.length, i + q.length + n);
  return (from ? "…" : "") + t.slice(from, to) + (to < t.length ? "…" : "");
}

export function search(userId: number, raw: string): Hit[] {
  const q = flat(raw).slice(0, 50);
  if (!q) return [];
  const L = like(q);
  const lower = q.toLowerCase();
  const mine = "JOIN teams t ON t.id = x.team_id JOIN team_members m ON m.team_id = x.team_id AND m.user_id = ?";

  // 문서: 제목이 맞는 것 먼저, 그다음 글 속에서
  const docs = all<{ id: number; title: string; team: string }>(
    `SELECT x.id, x.title, t.name team FROM docs x ${mine} WHERE x.deleted_at IS NULL ORDER BY x.updated_at DESC`,
    userId,
  );
  const docHits = docs
    .map((d) => {
      const body = withoutMarkers(peekText(d.id));
      const inTitle = d.title.toLowerCase().includes(lower);
      const inBody = body.toLowerCase().includes(lower);
      return inTitle || inBody ? { d, rank: inTitle ? 0 : 1, text: inBody ? around(body, q) : around(body, "") } : null;
    })
    .filter((h) => h !== null)
    .sort((a, b) => a.rank - b.rank)
    .slice(0, MAX)
    .map(({ d, text }) => ({ kind: "문서", title: d.title, text, link: `/docs/${d.id}`, team: d.team }));

  const tasks = all<{ id: number; title: string; done: number; team_id: number; team: string; who: string | null }>(
    `SELECT x.id, x.title, x.done, x.team_id, t.name team, u.name who FROM tasks x ${mine} LEFT JOIN users u ON u.id = x.assignee_id
     WHERE x.title LIKE ? ESCAPE '\\' ORDER BY x.done, x.id DESC LIMIT ${MAX}`,
    userId,
    L,
  ).map((k) => ({ kind: "할 일", title: k.title, text: [k.who && `${k.who} 맡음`, k.done ? "끝남" : "안 끝남"].filter(Boolean).join(", "), link: `/teams/${k.team_id}#tasks`, team: k.team }));

  const chat = all<{ body: string; team_id: number; team: string; who: string; at: string }>(
    `SELECT x.body, x.team_id, t.name team, u.name who, x.created_at at FROM messages x ${mine} JOIN users u ON u.id = x.user_id
     WHERE x.body LIKE ? ESCAPE '\\' ORDER BY x.id DESC LIMIT ${MAX}`,
    userId,
    L,
  ).map((c) => ({ kind: "채팅", title: c.who, text: around(c.body, q), link: `/teams/${c.team_id}#chat`, team: c.team }));

  const comments = all<{ body: string; quote: string; doc_id: number; doc: string; team: string; who: string }>(
    `SELECT c.body, c.quote, x.id doc_id, x.title doc, t.name team, u.name who FROM comments c JOIN docs x ON x.id = c.doc_id ${mine}
     JOIN users u ON u.id = c.user_id WHERE x.deleted_at IS NULL AND (c.body LIKE ?2 ESCAPE '\\' OR c.quote LIKE ?2 ESCAPE '\\') ORDER BY c.id DESC LIMIT ${MAX}`,
    userId,
    L,
  ).map((c) => ({ kind: "댓글", title: `${c.who}, "${c.doc}"`, text: around(c.body.toLowerCase().includes(lower) ? c.body : c.quote, q), link: `/docs/${c.doc_id}#comments`, team: c.team }));

  const files = all<{ id: number; name: string; team: string; who: string }>(
    `SELECT x.id, x.name, t.name team, u.name who FROM files x ${mine} JOIN users u ON u.id = x.uploader_id
     WHERE x.name LIKE ? ESCAPE '\\' ORDER BY x.id DESC LIMIT ${MAX}`,
    userId,
    L,
  ).map((f) => ({ kind: "자료", title: f.name, text: `${f.who} 올림`, link: `/api/files/${f.id}`, team: f.team }));

  return [...docHits, ...tasks, ...chat, ...comments, ...files];
}

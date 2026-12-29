import "server-only";
import { all } from "@/lib/db";
import { answersOf } from "@/lib/aiLog";
import { authorship, type DocRow } from "@/lib/docs";
import { headingLines } from "@/lib/docView";
import { blockLines } from "@/lib/blocks";
import { doneTasks } from "@/lib/tasks";
import { listMembers } from "@/lib/teams";
import { originOf, type Origin } from "@/lib/origin";

const DAY = (c: string) => `date(${c}, '+9 hours')`;

/** 이 문서의 근거 (읽기만 한다) */
export function originData(doc: DocRow): { text: string; origins: Origin[] } {
  const runs = authorship(doc.id);
  const text = runs.map((r) => r.text).join("");
  const names: Record<number, string> = {};
  for (const r of all<{ id: number; name: string }>(
    "SELECT DISTINCT u.id, u.name FROM doc_clients c JOIN users u ON u.id = c.user_id WHERE c.doc_id = ?",
    doc.id,
  ))
    names[r.id] = r.name;
  for (const m of listMembers(doc.team_id)) names[m.id] = m.name;
  // 넣기 전 글: 그 전까지 남은 모든 버전 (예전 버전으로 되돌린 글을 AI 글로 보지 않게)
  const versions = all<{ id: number; text: string }>("SELECT id, text FROM doc_versions WHERE doc_id = ? ORDER BY id", doc.id);
  const upTo = (id: number) => (versions.some((v) => v.id === id) ? versions.filter((v) => v.id <= id).map((v) => v.text).join("\n") : null);
  const origins = originOf(text, {
    runs,
    names,
    heads: headingLines(text),
    blocks: blockLines(text),
    answers: answersOf(doc.id),
    suggestions: all(
      `SELECT u.name, b.name AS "by", s.via, s.replace, ${DAY("s.created_at")} AS day
       FROM suggestions s JOIN users u ON u.id = s.user_id LEFT JOIN users b ON b.id = s.decided_by
       WHERE s.doc_id = ? AND s.status = 'accepted' ORDER BY s.id`,
      doc.id,
    ),
    drafts: all<{ version_id: number; name: string; via: string; job: string; day: string }>(
      `SELECT a.version_id, u.name, a.via, a.job, ${DAY("a.created_at")} AS day
       FROM ai_drafts a JOIN users u ON u.id = a.user_id WHERE a.doc_id = ? AND a.undone = 0 ORDER BY a.id`,
      doc.id,
    ).map((d) => ({ ...d, before: upTo(d.version_id) })),
    chats: all(
      `SELECT u.name, m.body, ${DAY("m.created_at")} AS day
       FROM messages m JOIN users u ON u.id = m.user_id WHERE m.team_id = ? AND m.via_ai = 0 ORDER BY m.id`,
      doc.team_id,
    ),
    tasks: doneTasks(doc.team_id).map((t) => ({ name: names[t.user_id] ?? null, title: t.title, day: t.day })),
    files: all(
      `SELECT f.name, u.name AS who, ${DAY("f.created_at")} AS day
       FROM files f JOIN users u ON u.id = f.uploader_id WHERE f.team_id = ? ORDER BY f.id`,
      doc.team_id,
    ),
  });
  return { text, origins };
}

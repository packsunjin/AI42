import "server-only";
import { all, get } from "./db";
import { docText, getDoc, listDocs, type DocRow } from "./docs";
import { headingLines } from "./docView";
import { progressOf } from "./next";
import { peerReport } from "./peer";
import { summaryOf } from "./summary";
import { daysTo, doneTasks } from "./tasks";
import { listMembers } from "./teams";
import type { NoteFacts } from "./teacherDraft";

/*
 * 선생님 화면: 수업 한눈에(모둠 × 보고서), 세특 초안 재료, 한 번에 피드백.
 * 모두 classFor(수업을 만든 선생님)로 막은 화면에서만 부른다.
 */

export type ReportRow = {
  docId: number;
  title: string;
  n: number;
  of: number;
  last: string | null; // 마지막으로 고친 때 (UTC)
  idle: number | null; // 고친 지 며칠
  due: string | null;
  dday: number | null;
  stuck: boolean; // 내는 날 전인데 3일 넘게 안 고침
  late: boolean;
  notes: number; // 선생님이 단 피드백 수
  chars: number; // 칸 없는 자유 문서의 글자 수 (공백 빼고), 칸 있는 문서는 0
};
export type TeamReports = { teamId: number; team: string; people: number; rows: ReportRow[]; late: boolean };

export function classReports(classId: number, teacherId: number): TeamReports[] {
  const teams = all<{ id: number; name: string }>("SELECT id, name FROM teams WHERE class_id = ? ORDER BY name", classId);
  return teams.map((t) => {
    const rows = listDocs(t.id).map((d): ReportRow => {
      const p = progressOf(d);
      const e = get<{ last: string | null; idle: number | null }>(
        "SELECT MAX(created_at) last, CAST(julianday('now') - julianday(MAX(created_at)) AS INTEGER) idle FROM doc_edits WHERE doc_id = ?",
        d.id,
      );
      const last = e?.last ?? null;
      const idle = last ? e!.idle : null;
      const dday = d.due ? daysTo(d.due) : null;
      const open = p.of === 0 || p.n < p.of;
      const stuck = dday !== null && dday >= 0 && open && (idle === null || idle >= 3);
      const late = stuck || (dday !== null && open && (dday < 0 || (dday <= 3 && p.of > 0 && p.n / p.of < 0.5)));
      const notes = get<{ n: number }>("SELECT COUNT(*) n FROM comments WHERE doc_id = ? AND user_id = ?", d.id, teacherId)?.n ?? 0;
      const chars = p.of ? 0 : docText(d.id).replace(/\s/g, "").length;
      return { docId: d.id, title: d.title, n: p.n, of: p.of, last, idle, due: d.due, dday, stuck, late, notes, chars };
    });
    const people = listMembers(t.id).filter((m) => m.role !== "teacher").length;
    return { teamId: t.id, team: t.name, people, rows, late: rows.some((r) => r.late) };
  });
}

/** 수업의 학생마다 세특 초안 재료: 많이 쓴 보고서 둘의 활동 요약 칸, 끝낸 일, 동료가 준 점수 */
export function classFacts(classId: number): NoteFacts[] {
  const teams = all<{ id: number; name: string }>("SELECT id, name FROM teams WHERE class_id = ? ORDER BY name", classId);
  const out: NoteFacts[] = [];
  for (const t of teams) {
    const docs = listDocs(t.id);
    const done = doneTasks(t.id);
    const peer = peerReport(t.id);
    for (const m of listMembers(t.id).filter((x) => x.role !== "teacher")) {
      const sums = docs
        .map((d) => ({ d, s: summaryOf(d, m.id) }))
        .filter((x) => x.s.chars > 0)
        .sort((a, b) => b.s.chars - a.s.chars)
        .slice(0, 2);
      const line = peer.lines.find((l) => l.id === m.id);
      const career = get<{ career: string }>("SELECT career FROM users WHERE id = ?", m.id)?.career ?? "";
      out.push({
        id: m.id,
        name: m.name,
        team: t.name,
        career: career.trim().slice(0, 30),
        docs: sums.map((x) => ({ title: x.d.title, slots: x.s.slots })),
        tasks: done.filter((x) => x.user_id === m.id).map((x) => x.title.trim()).filter(Boolean).slice(0, 6),
        peer: line && line.got.length ? { avg: line.avg, notes: line.got.map((g) => g.note).filter(Boolean).slice(0, 4) } : null,
      });
    }
  }
  return out;
}

/** 이 수업에 연결된 모둠의 보고서인지 */
export function classDoc(classId: number, docId: number): (DocRow & { team: string }) | null {
  const d = getDoc(docId);
  if (!d) return null;
  const t = get<{ name: string }>("SELECT name FROM teams WHERE id = ? AND class_id = ?", d.team_id, classId);
  return t ? { ...d, team: t.name } : null;
}

export type Part = { title: string; head: string; text: string };

/** 소제목마다 그 아래 글. head 는 글에 있는 그대로의 소제목 줄 (댓글 인용으로 쓴다) */
export function docParts(docId: number): Part[] {
  const text = docText(docId);
  const heads = headingLines(text);
  const out: Part[] = [];
  const first: Part = { title: "처음", head: "", text: "" };
  let cur = first;
  text.split("\n").forEach((l, i) => {
    if (heads.has(i)) out.push((cur = { title: l.trim().replace(/^#{1,3}\s/, ""), head: l.trim(), text: "" }));
    else cur.text += l + "\n";
  });
  if (first.text.trim() || !out.length) out.unshift(first);
  return out.map((p) => ({ ...p, text: p.text.trim() }));
}

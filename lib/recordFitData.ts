import "server-only";
import { all } from "./db";
import { getDoc } from "./docs";
import { fitJosa } from "./josa";
import { listBooks, myDocs } from "./reading";
import { recordLine } from "./readingText";
import { KIND_ORDER, type Piece } from "./recordFit";
import { SLOTS, docSubject, summaryOf } from "./summary";

/* 과목별 세특 맞추기에 쓸 내 조각: 활동 요약 칸, 독서 기록, 실험 일지. 읽기만 한다 */

export type FitSubject = { name: string; pieces: Piece[] };

type Note = { memo: string; value: string; unit: string; trials: string };

/** 내가 적은 실험 일지를 한 문장으로 */
export function labLine(docId: number, userId: number): string {
  const ns = all<Note>("SELECT memo, value, unit, trials FROM lab_notes WHERE doc_id = ? AND user_id = ? ORDER BY at, id", docId, userId);
  if (!ns.length) return "";
  const vals = ns
    .filter((n) => n.value.trim())
    .slice(0, 3)
    .map((n) => `${n.memo.trim() || "값"} ${n.value.trim()}${n.unit.trim()}`.trim());
  const thrice = ns.some((n) => (n.trials ?? "").split(",").filter(Boolean).length >= 3);
  let s = `실험 과정을 실험 일지에 ${ns.length}번 기록함.`;
  if (vals.length) {
    const last = vals[vals.length - 1];
    s += ` ${vals.join(", ")}${fitJosa(last, "으로")} 직접 측정함.`;
  }
  if (thrice) s += " 같은 조건에서 3번 재어 평균을 냄.";
  return s;
}

export function fitSubjects(userId: number, career: string): FitSubject[] {
  const by = new Map<string, Piece[]>();
  const add = (subject: string, p: Piece) => by.set(subject, [...(by.get(subject) ?? []), p]);
  const subjectOfDoc = new Map<number, string>();
  for (const d of myDocs(userId)) {
    const doc = getDoc(d.id);
    if (!doc) continue;
    const subject = docSubject(d.id, d.team, d.title);
    subjectOfDoc.set(d.id, subject);
    const s = summaryOf(doc, userId).slots;
    for (const slot of SLOTS) {
      const text = s[slot.id].trim();
      add(subject, { id: `${d.id}:${slot.id}`, kind: slot.id, source: d.title, text, docId: d.id, slot: slot.id, on: !!text });
    }
    const lab = labLine(d.id, userId);
    if (lab) add(subject, { id: `${d.id}:lab`, kind: "lab", source: d.title, text: lab, docId: d.id, on: true });
  }
  const loose: Piece[] = [];
  for (const b of listBooks(userId)) {
    const text = recordLine(b, career);
    if (!text) continue;
    const p: Piece = { id: `book:${b.id}`, kind: "book", source: b.title, text, docId: b.doc_id ?? undefined, on: !!b.doc_id };
    if (b.doc_id && subjectOfDoc.has(b.doc_id)) add(subjectOfDoc.get(b.doc_id)!, p);
    else loose.push(p);
  }
  // 보고서에 안 이은 책은 어느 과목에나 넣을 수 있게 (처음엔 안 고름)
  for (const ps of by.values()) ps.push(...loose);
  const docs = [...subjectOfDoc.keys()];
  const at = (p: Piece) => (p.docId && docs.includes(p.docId) ? docs.indexOf(p.docId) : docs.length);
  const rank = (p: Piece) => at(p) * 10 + KIND_ORDER.indexOf(p.kind);
  return [...by.entries()]
    .map(([name, pieces]) => ({ name, pieces: pieces.sort((a, b) => rank(a) - rank(b)) }))
    .filter((s) => s.pieces.some((p) => p.text || p.slot))
    .sort((a, b) => a.name.localeCompare(b.name, "ko"));
}

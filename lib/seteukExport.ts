import "server-only";
import { all, db } from "./db";
import { countText } from "./neis";
import { LIMITS, fitRecord } from "./recordFit";
import { classSeteuk, type SeteukStudent } from "./teacherSeteuk";

/*
 * 선생님 세특 반 전체 내보내기 (/classes/[id]/seteuk/export).
 * 학생마다 세특 한 칸, 나이스 바이트, 한도(1500바이트) 넘음. 엑셀용 CSV(BOM)와 나이스 붙여넣기용 글로 내려준다.
 * 고친 글은 선생님 기기(localStorage)에 있어서 화면이 보내 준 글을 쓰고, 없으면 고른 조각으로 지은 초안을 쓴다.
 */

export const NEIS_LIMIT = LIMITS[0]; // 1500바이트
export type ExportRow = { id: number; no: number | null; name: string; team: string; text: string; bytes: number; chars: number; over: boolean };

/** 고른 조각(처음 고른 것)으로 지은 초안. 화면(components/TeacherSeteukStudent.tsx finalOf)과 같은 규칙 */
export const draftOf = (s: SeteukStudent) =>
  fitRecord(s.pieces.filter((p) => p.on).map((p) => ({ kind: p.fit, text: p.text })), NEIS_LIMIT, { career: s.career }).text;

export function classNumbers(classId: number): Map<number, number> {
  return new Map(all<{ user_id: number; no: number }>("SELECT user_id, no FROM class_numbers WHERE class_id = ?", classId).map((r) => [r.user_id, r.no]));
}

/** 번호 저장. 이 수업 학생만, 1~99. null 이면 지운다 */
export function setNumbers(classId: number, numbers: Record<string, number | null>, students: SeteukStudent[]) {
  const ids = new Set(students.map((s) => s.id));
  const put = db.prepare("INSERT INTO class_numbers (class_id, user_id, no) VALUES (?, ?, ?) ON CONFLICT(class_id, user_id) DO UPDATE SET no = excluded.no");
  const del = db.prepare("DELETE FROM class_numbers WHERE class_id = ? AND user_id = ?");
  let n = 0;
  for (const [k, v] of Object.entries(numbers)) {
    const id = Number(k);
    if (!ids.has(id)) continue;
    if (v === null) del.run(classId, id);
    else if (Number.isInteger(v) && v >= 1 && v <= 99) put.run(classId, id, v);
    else continue;
    n++;
  }
  return n;
}

/** 번호 차례 (번호 없는 학생은 뒤에, 이름 가나다 차례) */
export function sortRows<T extends { no: number | null; name: string }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => (a.no ?? 1000) - (b.no ?? 1000) || a.name.localeCompare(b.name, "ko"));
}

export function rowOf(s: SeteukStudent, no: number | null, text: string): ExportRow {
  const t = text.replace(/\r/g, "").trim();
  const c = countText(t);
  return { id: s.id, no, name: s.name, team: s.team, text: t, bytes: c.bytes, chars: c.chars, over: c.bytes > NEIS_LIMIT };
}

/** texts: 화면이 보낸 학생별 글 (선생님 기기에서 고친 글). 없는 학생은 초안 */
export function exportRows(classId: number, texts: Record<string, string> = {}): ExportRow[] {
  const nos = classNumbers(classId);
  return sortRows(classSeteuk(classId).map((s) => rowOf(s, nos.get(s.id) ?? null, typeof texts[s.id] === "string" ? texts[s.id].slice(0, 6000) : draftOf(s))));
}

const cell = (v: string | number) => {
  let s = String(v);
  if (/^[=+\-@]/.test(s)) s = "'" + s; // 엑셀이 수식으로 실행하지 않게
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** 엑셀에서 바로 열리는 CSV (UTF-8 BOM) */
export function toCsv(rows: ExportRow[]) {
  const head = ["번호", "이름", "모둠", "세특", "바이트", "글자", "한도 넘음"];
  const body = rows.map((r) => [r.no ?? "", r.name, r.team, r.text, r.bytes, r.chars, r.over ? `${r.bytes - NEIS_LIMIT}바이트 넘음` : ""]);
  return "\uFEFF" + [head, ...body].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

/** 나이스 붙여넣기용: 학생마다 한 덩이, 번호 차례. 첫 줄은 번호와 이름, 다음 줄부터 세특 */
export function toNeisText(rows: ExportRow[]) {
  return (
    rows
      .map((r) => {
        const head = [r.no ? `${r.no}번` : "", r.name, `${r.bytes.toLocaleString()}/${NEIS_LIMIT.toLocaleString()}바이트`, r.over ? "넘음" : ""].filter(Boolean).join(" ");
        return `${head}\r\n${r.text.replace(/\n/g, "\r\n")}`;
      })
      .join("\r\n\r\n") + "\r\n"
  );
}

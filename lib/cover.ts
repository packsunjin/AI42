import "server-only";
import { db, get } from "./db";
import type { DocRow } from "./docs";
import { COVER, readCover, type Cover } from "./paper";
import { listMembers, type Team } from "./teams";

/** 학교 양식에 붙여 넣는 글이라 제목이 필요 없는 문서 */
const PLAIN = ["setuk", "autonomy", "club", "career", "behavior"];

/** 완성본의 제목과 이름. 아직 정하지 않았으면 모둠에서 아는 것으로 채운다 */
export function coverOf(doc: DocRow, team: Team): Cover {
  const saved = get<{ cover: string }>("SELECT cover FROM docs WHERE id = ?", doc.id)?.cover;
  if (saved) return readCover(saved);
  const people = listMembers(team.id);
  const students = people.filter((m) => m.role !== "teacher");
  const teacher = people.find((m) => m.role === "teacher")?.name ?? "";
  const [y, m, d] = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10).split("-").map(Number);
  return {
    ...COVER,
    look: PLAIN.includes(doc.kind) ? "none" : "top",
    team: students.length > 1 ? team.name : "",
    who: students.map((s) => s.name).sort((a, b) => a.localeCompare(b, "ko")).join("\n"), // 출석 번호는 보통 가나다순
    teacher: teacher && !/선생님$/.test(teacher) ? `${teacher} 선생님` : teacher,
    date: `${y}년 ${m}월 ${d}일`,
  };
}

export const saveCover = (docId: number, cover: Cover) => db.prepare("UPDATE docs SET cover = ? WHERE id = ?").run(JSON.stringify(cover), docId);

import "server-only";
import { all, db } from "./db";
import { docSubject, subjectOf } from "./summary";
import { addDays, isDay, type CalItem, type Exam } from "./calendarDays";

/*
 * 수행평가 달력: 내 모둠 문서의 내는 날, 내가 맡은 안 끝난 할 일 마감을 한 곳에.
 * 과목은 수업 이름(있으면)과 모둠 이름, 문서 제목으로 짐작한다 (lib/summary.ts subjectOf).
 */
export function calendarItems(userId: number, today: string): CalItem[] {
  const from = addDays(today, -120);
  const docs = all<{ id: number; title: string; due: string; team: string; klass: string | null }>(
    `SELECT d.id, d.title, d.due, t.name team, c.name klass FROM docs d JOIN teams t ON t.id = d.team_id LEFT JOIN classes c ON c.id = t.class_id
     JOIN team_members m ON m.team_id = d.team_id AND m.user_id = ? AND m.role != 'teacher' AND m.team_id NOT IN (SELECT id FROM teams WHERE archived_at IS NOT NULL)
     WHERE d.deleted_at IS NULL AND d.due IS NOT NULL AND d.due >= ? ORDER BY d.due, d.id`,
    userId,
    from,
  );
  const tasks = all<{ id: number; title: string; due: string; team_id: number; team: string; klass: string | null }>(
    `SELECT k.id, k.title, k.due, k.team_id, t.name team, c.name klass FROM tasks k JOIN teams t ON t.id = k.team_id LEFT JOIN classes c ON c.id = t.class_id
     JOIN team_members m ON m.team_id = k.team_id AND m.user_id = ?1 AND m.team_id NOT IN (SELECT id FROM teams WHERE archived_at IS NOT NULL)
     WHERE k.assignee_id = ?1 AND k.done = 0 AND k.due IS NOT NULL AND k.due >= ?2 ORDER BY k.due, k.id`,
    userId,
    from,
  );
  const sub = (klass: string | null, team: string, title: string) => subjectOf(klass ? `${klass} ${team}` : team, title);
  return [
    ...docs.map((d) => ({ key: `d${d.id}`, kind: "due" as const, day: d.due, title: d.title, team: d.team, subject: docSubject(d.id, d.team, d.title), href: `/docs/${d.id}` })),
    ...tasks.map((k) => ({ key: `t${k.id}`, kind: "task" as const, day: k.due, title: k.title, team: k.team, subject: sub(k.klass, k.team, k.title), href: `/teams/${k.team_id}/tasks` })),
  ].sort((a, b) => a.day.localeCompare(b.day) || a.kind.localeCompare(b.kind));
}

export const listExams = (userId: number) =>
  all<Exam>(`SELECT id, name, start_day AS "start", end_day AS "end" FROM exam_periods WHERE user_id = ? ORDER BY start_day, id`, userId);

/** 시험 기간 하나 넣기. 안 되면 까닭 */
export function addExam(userId: number, name: string, start: string, end: string): string | null {
  const n = String(name ?? "").trim().slice(0, 30) || "시험 기간";
  if (!isDay(start)) return "시작하는 날을 골라 주세요.";
  if (!end) end = start;
  if (!isDay(end)) return "끝나는 날을 골라 주세요.";
  if (end < start) [start, end] = [end, start];
  if (Date.parse(end) - Date.parse(start) > 31 * 86400000) return "시험 기간은 한 달 안으로 적어 주세요.";
  if (listExams(userId).length >= 20) return "시험 기간은 20개까지 적을 수 있어요.";
  db.prepare("INSERT INTO exam_periods (user_id, name, start_day, end_day) VALUES (?, ?, ?, ?)").run(userId, n, start, end);
  return null;
}

export const dropExam = (userId: number, id: number) => db.prepare("DELETE FROM exam_periods WHERE id = ? AND user_id = ?").run(id, userId);

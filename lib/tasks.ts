import "server-only";
import { all } from "./db";

export type Task = {
  id: number;
  title: string;
  assignee_id: number | null;
  assignee: string | null;
  due: string | null;
  done: number;
  done_by_name: string | null;
};

/** 안 끝난 것 먼저, 마감 가까운 순 */
export const listTasks = (teamId: number) =>
  all<Task>(
    `SELECT t.id, t.title, t.assignee_id, a.name assignee, t.due, t.done, b.name done_by_name
     FROM tasks t LEFT JOIN users a ON a.id = t.assignee_id LEFT JOIN users b ON b.id = t.done_by
     WHERE t.team_id = ? ORDER BY t.done, t.due IS NULL, t.due, t.id`,
    teamId,
  );

/** 오늘(한국 시간)부터 그날까지 남은 날. 지났으면 0보다 작다 */
export const daysTo = (day: string) => Math.round((new Date(day).getTime() - new Date(new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Seoul" })).getTime()) / 86400000);
/** D-day 글. 지났으면 "D+3" */
export function dday(due: string): string {
  const n = daysTo(due);
  return n === 0 ? "D-day" : n > 0 ? `D-${n}` : `D+${-n}`;
}

/** 끝낸 일. user_id: 맡은 사람(없으면 끝낸 사람), seen: 봤다고 확인해 준 모둠원 */
export type DoneTask = { id: number; user_id: number; title: string; day: string; seen: string | null };
export const doneTasks = (teamId: number) =>
  all<DoneTask>(
    `SELECT t.id, COALESCE(t.assignee_id, t.done_by) user_id, t.title, date(t.done_at, '+9 hours') day, s.name seen
     FROM tasks t LEFT JOIN users s ON s.id = t.seen_by WHERE t.team_id = ? AND t.done = 1 ORDER BY t.done_at, t.id`,
    teamId,
  );

export type MyTask = { id: number; team_id: number; team: string; title: string; due: string | null };

/** 내가 맡은 안 끝난 할 일 (모든 모둠), 마감 가까운 순 */
export const myTasks = (userId: number) =>
  all<MyTask>(
    `SELECT t.id, t.team_id, m.name team, t.title, t.due FROM tasks t JOIN teams m ON m.id = t.team_id
     JOIN team_members tm ON tm.team_id = t.team_id AND tm.user_id = ?1
     WHERE t.assignee_id = ?1 AND t.done = 0 ORDER BY t.due IS NULL, t.due, t.id LIMIT 30`,
    userId,
  );

/** 모둠별 할 일 진행: 끝낸 수, 전체 수, 가장 가까운 마감 */
export function taskStats(teamId: number) {
  const r = all<{ done: number; total: number; next: string | null }>(
    `SELECT COALESCE(SUM(done), 0) done, COUNT(*) total, MIN(CASE WHEN done = 0 THEN due END) next FROM tasks WHERE team_id = ?`,
    teamId,
  )[0];
  return r;
}

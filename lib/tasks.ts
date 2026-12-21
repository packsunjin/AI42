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

/** 오늘(한국 시간) 기준 D-day 글. 지났으면 "D+3" */
export function dday(due: string): string {
  const today = new Date(new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Seoul" }));
  const n = Math.round((new Date(due).getTime() - today.getTime()) / 86400000);
  return n === 0 ? "D-day" : n > 0 ? `D-${n}` : `D+${-n}`;
}

/** 사람별 끝낸 할 일 수 (맡은 사람, 없으면 끝낸 사람) */
export const doneBy = (teamId: number) =>
  new Map(
    all<{ user_id: number; n: number }>(
      `SELECT COALESCE(assignee_id, done_by) user_id, COUNT(*) n FROM tasks
       WHERE team_id = ? AND done = 1 GROUP BY COALESCE(assignee_id, done_by)`,
      teamId,
    ).map((r) => [r.user_id, r.n]),
  );

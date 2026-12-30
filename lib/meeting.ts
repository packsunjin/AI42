import "server-only";
import { all, db, get, logActivity } from "./db";
import { publish } from "./events";
import { onTaskAssigned, today } from "./notify";
import { linesOf, type Meeting, type MeetingTask } from "./meetingLines";
import { dayLabel } from "./when";

/*
 * 모둠 회의록: 회의 날짜, 참석, 정한 것, 할 일, 다음 회의. 칸마다 따로 저장하고 모둠원 화면에 바로 따라 바뀐다 (events "meeting").
 * 할 일 칸의 줄은 할 일 탭의 할 일이 된다 (tasks.meeting_id). 회의록은 보고서 "과정" 칸의 근거로 복사해 쓴다.
 */
export const FIELDS = ["day", "attend", "decided", "todo", "next_day", "next_what"] as const;
export type Field = (typeof FIELDS)[number];
const MAX: Record<Field, number> = { day: 10, attend: 400, decided: 4000, todo: 3000, next_day: 10, next_what: 1000 };

export type { Meeting, MeetingTask } from "./meetingLines";
export type MeetingRow = { id: number; day: string; attend: string; decided: string; next_day: string; n: number; done: number };

const crewOf = (teamId: number) =>
  all<{ id: number; name: string }>(
    "SELECT u.id, u.name FROM team_members m JOIN users u ON u.id = m.user_id WHERE m.team_id = ? AND m.role != 'teacher' ORDER BY m.joined_at, u.id",
    teamId,
  );

export const listMeetings = (teamId: number) =>
  all<MeetingRow>(
    `SELECT m.id, m.day, m.attend, m.decided, m.next_day,
       (SELECT COUNT(*) FROM tasks t WHERE t.meeting_id = m.id) n, (SELECT COALESCE(SUM(done), 0) FROM tasks t WHERE t.meeting_id = m.id) done
     FROM meetings m WHERE m.team_id = ? ORDER BY m.day DESC, m.id DESC`,
    teamId,
  );

export const getMeeting = (teamId: number, id: number) =>
  get<Meeting>(
    `SELECT m.id, m.day, m.attend, m.decided, m.todo, m.next_day, m.next_what, m.updated_at, u.name editor
     FROM meetings m LEFT JOIN users u ON u.id = m.updated_by WHERE m.id = ? AND m.team_id = ?`,
    id,
    teamId,
  );

export const meetingTasks = (id: number) =>
  all<MeetingTask>(
    "SELECT t.id, t.title, a.name who, t.due, t.done FROM tasks t LEFT JOIN users a ON a.id = t.assignee_id WHERE t.meeting_id = ? ORDER BY t.id",
    id,
  );

/** 이 회의 바로 앞 회의 (지난번에 맡은 일이 끝났는지 보려고) */
export const prevMeeting = (teamId: number, m: { id: number; day: string }) =>
  get<{ id: number; day: string }>(
    "SELECT id, day FROM meetings WHERE team_id = ? AND (day < ? OR (day = ? AND id < ?)) ORDER BY day DESC, id DESC LIMIT 1",
    teamId,
    m.day,
    m.day,
    m.id,
  );

/** 앞으로 있을 다음 회의 (가장 가까운 것) */
export const nextMeeting = (teamId: number) =>
  get<{ id: number; next_day: string; next_what: string }>(
    "SELECT id, next_day, next_what FROM meetings WHERE team_id = ? AND next_day >= ? ORDER BY next_day, id DESC LIMIT 1",
    teamId,
    today(),
  );

/** 새 회의록: 오늘, 만든 사람은 참석 */
export function createMeeting(teamId: number, userId: number): number {
  const day = today();
  const r = db.prepare("INSERT INTO meetings (team_id, day, attend, created_by, updated_by) VALUES (?, ?, ?, ?, ?)").run(teamId, day, String(userId), userId, userId);
  logActivity(teamId, userId, "meeting.add", dayLabel(day));
  return Number(r.lastInsertRowid);
}

const isDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

/** 칸 하나 저장. 못 하면 까닭 */
export function saveField(teamId: number, id: number, user: { id: number; name: string }, field: string, value: string): string | null {
  if (!(FIELDS as readonly string[]).includes(field)) return "없는 칸이에요.";
  const f = field as Field;
  let v = String(value ?? "").replace(/\r/g, "");
  if (v.length > MAX[f]) return `${MAX[f]}자까지 쓸 수 있어요.`;
  if (f === "day" && !isDay(v)) return "날짜를 골라 주세요.";
  if (f === "next_day" && v && !isDay(v)) return "날짜를 골라 주세요.";
  if (f === "attend") {
    const ok = new Set(crewOf(teamId).map((m) => m.id));
    v = [...new Set(v.split(",").map(Number).filter((n) => ok.has(n)))].join(",");
  }
  const r = db.prepare(`UPDATE meetings SET ${f} = ?, updated_by = ?, updated_at = datetime('now') WHERE id = ? AND team_id = ?`).run(v, user.id, id, teamId);
  if (!r.changes) return "회의록을 찾을 수 없어요.";
  publish(teamId, { type: "meeting", id, by: user.id, name: user.name, field: f });
  return null;
}

/** 할 일 칸의 줄을 할 일로. 이미 만든 이름은 건너뛴다. 만든 수 */
export function makeTasks(teamId: number, id: number, userId: number): number | string {
  const m = getMeeting(teamId, id);
  if (!m) return "회의록을 찾을 수 없어요.";
  const crew = crewOf(teamId);
  const lines = linesOf(m.todo, crew, today());
  if (!lines.length) return "할 일 칸에 한 줄에 하나씩 적어 주세요.";
  const have = new Set(meetingTasks(id).map((t) => t.title));
  const ins = db.prepare("INSERT INTO tasks (team_id, title, assignee_id, due, created_by, meeting_id) VALUES (?, ?, ?, ?, ?, ?)");
  let n = 0;
  for (const l of lines) {
    if (have.has(l.title)) continue;
    ins.run(teamId, l.title, l.who, l.due, userId, id);
    onTaskAssigned(teamId, userId, l.who, l.title, l.due);
    n++;
  }
  if (n) {
    logActivity(teamId, userId, "task.add", `${dayLabel(m.day)} 회의 할 일 ${n}개`);
    publish(teamId, { type: "docs" });
    publish(teamId, { type: "meeting", id, by: userId, name: "", field: "tasks" });
  }
  return n;
}

export function removeMeeting(teamId: number, id: number) {
  db.prepare("UPDATE tasks SET meeting_id = NULL WHERE meeting_id = ? AND team_id = ?").run(id, teamId); // 만든 할 일은 남긴다
  db.prepare("DELETE FROM meetings WHERE id = ? AND team_id = ?").run(id, teamId);
  publish(teamId, { type: "meeting", id, by: 0, name: "", field: "removed" });
}

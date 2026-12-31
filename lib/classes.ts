import "server-only";
import { all, db, get, logActivity } from "./db";
import { newInviteCode } from "./teams";
import { publish } from "./events";

/*
 * 수업 모드. 선생님이 수업(학급)을 만들고, 모둠이 수업 코드로 연결한다.
 * 선생님이 "수업 시작"~"수업 끝"을 누른 사이에 쓴 글자는 "수업 중 작성"으로 따로 센다.
 * (2026년부터 과제형 수행평가는 수업 시간 안에서 하도록 바뀜)
 */

export type Klass = { id: number; name: string; teacher_id: number; code: string; created_at: string; school?: string; archived_at?: string | null };
export type Session = { id: number; class_id: number; started_at: string; ended_at: string | null };

export function createClass(teacherId: number, name: string): number {
  const code = "C" + newInviteCode().slice(1);
  const r = db.prepare("INSERT INTO classes (name, teacher_id, code) VALUES (?, ?, ?)").run(name, teacherId, code);
  return Number(r.lastInsertRowid);
}

export const myClasses = (teacherId: number) =>
  all<Klass & { teams: number; live: number }>(
    `SELECT c.*, (SELECT COUNT(*) FROM teams t WHERE t.class_id = c.id) teams,
            EXISTS(SELECT 1 FROM class_sessions s WHERE s.class_id = c.id AND s.ended_at IS NULL) live
     FROM classes c WHERE c.teacher_id = ? AND c.archived_at IS NULL ORDER BY c.id DESC`,
    teacherId,
  );

/** 학년을 끝내 보관한 수업 (BE r24): 수업 목록 아래에 접어 둔다 */
export const endedClasses = (teacherId: number) =>
  all<Klass & { teams: number }>(
    "SELECT c.*, (SELECT COUNT(*) FROM teams t WHERE t.class_id = c.id) teams FROM classes c WHERE c.teacher_id = ? AND c.archived_at IS NOT NULL ORDER BY c.archived_at DESC",
    teacherId,
  );

export function classFor(id: number, teacherId: number): Klass | null {
  return get<Klass>("SELECT * FROM classes WHERE id = ? AND teacher_id = ?", id, teacherId) ?? null;
}

export const classOfTeam = (teamId: number) =>
  get<Klass>("SELECT c.* FROM classes c JOIN teams t ON t.class_id = c.id WHERE t.id = ?", teamId) ?? null;

export const liveSession = (classId: number) =>
  get<Session>("SELECT * FROM class_sessions WHERE class_id = ? AND ended_at IS NULL", classId) ?? null;

export const sessions = (classId: number) =>
  all<Session>("SELECT * FROM class_sessions WHERE class_id = ? ORDER BY id DESC LIMIT 30", classId);

/** 수업 시작/끝. 이미 시작했으면 끝낸다. */
export function toggleSession(classId: number) {
  const live = liveSession(classId);
  if (live) db.prepare("UPDATE class_sessions SET ended_at = datetime('now') WHERE id = ?").run(live.id);
  else db.prepare("INSERT INTO class_sessions (class_id) VALUES (?)").run(classId);
  for (const t of all<{ id: number }>("SELECT id FROM teams WHERE class_id = ?", classId)) publish(t.id, { type: "members" });
}

/** 모둠을 수업에 연결한다. 수업을 만든 선생님은 읽기 전용 선생님으로 모둠에 들어간다 (모둠 패스 없어도 됨). */
export function linkTeam(teamId: number, userId: number, code: string): string | null {
  const c = get<Klass>("SELECT * FROM classes WHERE code = ?", code.trim().toUpperCase());
  if (!c) return "수업 코드를 찾을 수 없어요.";
  if (c.archived_at) return "학년을 끝낸 수업이에요. 선생님께 새 코드를 받아 주세요.";
  db.prepare("UPDATE teams SET class_id = ? WHERE id = ?").run(c.id, teamId);
  db.prepare("INSERT OR IGNORE INTO team_members (team_id, user_id, role) VALUES (?, ?, 'teacher')").run(teamId, c.teacher_id);
  logActivity(teamId, userId, "class.link", c.name);
  publish(teamId, { type: "members" });
  return null;
}

/** doc_edits e 한 줄이 수업 시간 안에 있었는지 (SQL 조각). e, d(docs), t(teams) 별칭을 쓴다. */
export const IN_CLASS = `EXISTS (SELECT 1 FROM class_sessions s WHERE s.class_id = t.class_id
  AND e.created_at >= s.started_at AND (s.ended_at IS NULL OR e.created_at < s.ended_at))`;

/** 사람별 수업 중/밖 직접 쓴 글자 (모둠 하나) */
export function inClassBy(teamId: number): Map<number, number> {
  const rows = all<{ user_id: number; n: number }>(
    `SELECT e.user_id, SUM(e.inserted) n FROM doc_edits e JOIN docs d ON d.id = e.doc_id JOIN teams t ON t.id = d.team_id
     WHERE d.team_id = ? AND e.via_ai = 0 AND ${IN_CLASS} GROUP BY e.user_id`,
    teamId,
  );
  return new Map(rows.map((r) => [r.user_id, r.n]));
}

export type ClassRow = {
  team_id: number;
  team: string;
  members: { id: number; name: string; inClass: number; outside: number; ai: number; recent: boolean }[];
};

/** 반 전체 대시보드: 모둠별, 사람별 수업 중/밖 글자와 최근 5분 활동 */
export function classBoard(classId: number): ClassRow[] {
  const teams = all<{ id: number; name: string }>("SELECT id, name FROM teams WHERE class_id = ? ORDER BY name", classId);
  return teams.map((t) => {
    const rows = all<{ id: number; name: string; inClass: number; outside: number; ai: number; recent: number }>(
      `SELECT u.id, u.name,
         COALESCE((SELECT SUM(e.inserted) FROM doc_edits e JOIN docs d ON d.id = e.doc_id JOIN teams t ON t.id = d.team_id
                   WHERE d.team_id = m.team_id AND e.user_id = u.id AND e.via_ai = 0 AND ${IN_CLASS}), 0) inClass,
         COALESCE((SELECT SUM(e.inserted) FROM doc_edits e JOIN docs d ON d.id = e.doc_id JOIN teams t ON t.id = d.team_id
                   WHERE d.team_id = m.team_id AND e.user_id = u.id AND e.via_ai = 0 AND NOT ${IN_CLASS}), 0) outside,
         COALESCE((SELECT SUM(e.inserted) FROM doc_edits e JOIN docs d ON d.id = e.doc_id
                   WHERE d.team_id = m.team_id AND e.user_id = u.id AND e.via_ai = 1), 0) ai,
         EXISTS(SELECT 1 FROM doc_edits e JOIN docs d ON d.id = e.doc_id WHERE d.team_id = m.team_id
                AND e.user_id = u.id AND e.created_at >= datetime('now', '-5 minutes')) recent
       FROM team_members m JOIN users u ON u.id = m.user_id
       WHERE m.team_id = ? AND m.role != 'teacher' ORDER BY m.joined_at, m.rowid`,
      t.id,
    );
    return { team_id: t.id, team: t.name, members: rows.map((r) => ({ ...r, recent: !!r.recent })) };
  });
}

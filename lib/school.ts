import "server-only";
import { all, db, get } from "./db";

/*
 * 학교 이름: 수업(선생님이 적음)과 학생 설정 (둘 다 선택). 다른 AI에 보낼 때 그 학교 이름을 가린다 (lib/hide.ts).
 * 학년 끝내기: 끝낸 모둠은 읽기만 (lib/teams.ts roleIn), 왼쪽 줄에서 숨기고 내 기록·검색에는 남긴다.
 */

export const cleanSchool = (s: string) => s.normalize("NFC").replace(/\s+/g, " ").trim().slice(0, 40);

export const mySchool = (userId: number) => get<{ school: string }>("SELECT school FROM users WHERE id = ?", userId)?.school ?? "";

export function setMySchool(userId: number, school: string) {
  db.prepare("UPDATE users SET school = ? WHERE id = ?").run(cleanSchool(school), userId);
}

export function setClassSchool(classId: number, teacherId: number, school: string): boolean {
  return db.prepare("UPDATE classes SET school = ? WHERE id = ? AND teacher_id = ?").run(cleanSchool(school), classId, teacherId).changes > 0;
}

/** 이 모둠에서 가릴 학교 이름들: 연결한 수업의 학교, 모둠 사람들이 설정에 적은 학교 */
export function teamSchools(teamId: number): string[] {
  const rows = all<{ school: string }>(
    `SELECT c.school FROM classes c JOIN teams t ON t.class_id = c.id WHERE t.id = ?
     UNION SELECT u.school FROM users u JOIN team_members m ON m.user_id = u.id WHERE m.team_id = ?`,
    teamId,
    teamId,
  );
  return [...new Set(rows.map((r) => r.school.trim()).filter(Boolean))];
}

/** 학년 끝내기 / 되살리기 */
export function setArchived(teamId: number, on: boolean) {
  db.prepare("UPDATE teams SET archived_at = ? WHERE id = ?").run(on ? new Date().toISOString() : null, teamId);
}

/** 이 사람의 끝낸 모둠 id */
export const archivedTeamIds = (userId: number) =>
  new Set(all<{ id: number }>("SELECT t.id FROM teams t JOIN team_members m ON m.team_id = t.id WHERE m.user_id = ? AND t.archived_at IS NOT NULL", userId).map((r) => r.id));

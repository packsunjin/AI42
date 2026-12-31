import "server-only";
import { randomBytes } from "node:crypto";
import { all, db, get } from "./db";

export type Team = {
  id: number;
  name: string;
  description: string;
  invite_code: string;
  owner_id: number;
  teacher_code: string | null;
  created_at: string;
  archived_at?: string | null; // 학년 끝내기 (읽기만, 왼쪽 줄에서 숨김)
};

export type Member = { id: number; name: string; email: string; role: string; joined_at: string };

export function newInviteCode(): string {
  // 8 chars, no confusing 0/O/1/I
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = randomBytes(8);
  const code = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
  // T·C·R로 시작하는 건 선생님·학급·추천 코드 (teacherCode, lib/classes.ts, refCode). 모둠 코드는 그 글자로 시작하지 않게
  return /^[TCR]/.test(code) ? newInviteCode() : code;
}

export function isMember(teamId: number, userId: number): boolean {
  return !!db
    .prepare("SELECT 1 FROM team_members WHERE team_id = ? AND user_id = ?")
    .get(teamId, userId);
}

/** Returns the team only if the user belongs to it. */
export function getTeamFor(teamId: number, userId: number): Team | null {
  if (!Number.isInteger(teamId) || !isMember(teamId, userId)) return null;
  return get<Team>("SELECT * FROM teams WHERE id = ?", teamId) ?? null;
}

export function listTeams(userId: number) {
  return all<Team & { member_count: number; doc_count: number; last_at: string | null }>(
    `SELECT t.*, (SELECT COUNT(*) FROM team_members m2 WHERE m2.team_id = t.id) AS member_count,
            (SELECT COUNT(*) FROM docs d WHERE d.team_id = t.id AND d.deleted_at IS NULL) AS doc_count,
            (SELECT MAX(a.created_at) FROM activity a WHERE a.team_id = t.id) AS last_at
     FROM teams t JOIN team_members m ON m.team_id = t.id
     WHERE m.user_id = ? ORDER BY t.created_at DESC, t.id DESC`,
    userId,
  );
}

export function listMembers(teamId: number): Member[] {
  return all<Member>(
    `SELECT u.id, u.name, u.email, m.role, m.joined_at FROM team_members m
     JOIN users u ON u.id = m.user_id WHERE m.team_id = ? ORDER BY m.joined_at, m.rowid`,
    teamId,
  );
}

/** 초대 코드의 모둠. 학생 초대 코드면 팀원, 선생님 초대 코드면 읽기 전용 선생님 */
export function teamByCode(raw: string): { id: number; name: string; role: "member" | "teacher" } | null {
  const code = raw.trim().toUpperCase();
  const t = code ? get<Team>("SELECT * FROM teams WHERE invite_code = ? OR teacher_code = ?", code, code) : undefined;
  return t ? { id: t.id, name: t.name, role: t.invite_code === code ? "member" : "teacher" } : null;
}

/**
 * 팀에서의 역할: 'owner' | 'member' | 'teacher', 팀원이 아니면 null.
 * 학년을 끝낸 모둠(teams.archived_at)은 모두 읽기만 하게 'teacher' 처럼 돌려준다. 진짜 역할은 realRoleIn
 */
export function roleIn(teamId: number, userId: number): string | null {
  const r = get<{ role: string; archived_at: string | null }>(
    "SELECT m.role, t.archived_at FROM team_members m JOIN teams t ON t.id = m.team_id WHERE m.team_id = ? AND m.user_id = ?",
    teamId,
    userId,
  );
  return r ? (r.archived_at ? "teacher" : r.role) : null;
}

/** 학년 끝내기와 상관없는 진짜 역할 (되살리기, 서로 평가 보기, 내 기록) */
export function realRoleIn(teamId: number, userId: number): string | null {
  return get<{ role: string }>("SELECT role FROM team_members WHERE team_id = ? AND user_id = ?", teamId, userId)?.role ?? null;
}

/** 학년을 끝낸 때. 안 끝냈으면 null */
export const archivedAt = (teamId: number) => get<{ archived_at: string | null }>("SELECT archived_at FROM teams WHERE id = ?", teamId)?.archived_at ?? null;

export const TEACHER_READ_ONLY = "선생님은 읽기만 할 수 있어요.";

/** 선생님 초대 코드. 예전 팀에는 없으니 처음 볼 때 만든다. */
export function teacherCode(team: Team): string {
  if (team.teacher_code) return team.teacher_code;
  const code = "T" + newInviteCode().slice(1);
  db.prepare("UPDATE teams SET teacher_code = ? WHERE id = ?").run(code, team.id);
  team.teacher_code = code; // 같은 화면에서 다시 불러도 같은 코드
  return code;
}

/** 추천 코드. 이 코드로 다른 모둠이 패스를 사면 두 모둠 다 기간이 늘어난다. */
export function refCode(teamId: number): string {
  const cur = get<{ ref_code: string | null }>("SELECT ref_code FROM teams WHERE id = ?", teamId)?.ref_code;
  if (cur) return cur;
  const code = "R" + newInviteCode().slice(1);
  db.prepare("UPDATE teams SET ref_code = ? WHERE id = ?").run(code, teamId);
  return code;
}

/** 왼쪽 줄 모둠 아래 문서: 모둠마다 최근에 고친 n개 */
export function recentDocs(userId: number, n = 5) {
  return all<{ id: number; title: string; team_id: number }>(
    `SELECT id, title, team_id FROM (
       SELECT d.id, d.title, d.team_id, ROW_NUMBER() OVER (PARTITION BY d.team_id ORDER BY d.updated_at DESC, d.id DESC) AS k
       FROM docs d JOIN team_members m ON m.team_id = d.team_id
       WHERE m.user_id = ? AND d.deleted_at IS NULL
     ) WHERE k <= ? ORDER BY team_id, k`,
    userId,
    n,
  );
}

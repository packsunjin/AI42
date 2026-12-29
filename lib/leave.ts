import "server-only";
import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { dropFile } from "./cloud";
import { all, db, get, logActivity, UPLOAD_DIR } from "./db";
import { renameSpeaker } from "./deckStore";
import { eraseLearn } from "./learn";
import { publish } from "./events";
import { listMembers, newInviteCode, roleIn } from "./teams";

export const students = (teamId: number) => listMembers(teamId).filter((m) => m.role !== "teacher");

/** 새 초대 링크. 예전 링크와 코드로는 더 못 들어온다 */
export function renewCodes(teamId: number) {
  db.prepare("UPDATE teams SET invite_code = ?, teacher_code = NULL WHERE id = ?").run(newInviteCode(), teamId);
}

export function makeOwner(teamId: number, userId: number) {
  db.prepare("UPDATE team_members SET role = 'member' WHERE team_id = ? AND role = 'owner'").run(teamId);
  db.prepare("UPDATE team_members SET role = 'owner' WHERE team_id = ? AND user_id = ?").run(teamId, userId);
  db.prepare("UPDATE teams SET owner_id = ? WHERE id = ?").run(userId, teamId);
}

/**
 * 모둠에서 나간다. by 가 다른 사람이면 내보내는 것이다.
 * 쓴 글과 기록은 모둠에 남고, 다시 들어오면 이어진다. 팀장이 나가면 먼저 들어온 학생이 팀장이 되고, 아무도 안 남으면 모둠을 지운다.
 */
export function leaveTeam(teamId: number, userId: number, by = userId) {
  const role = roleIn(teamId, userId);
  if (!role) return;
  db.prepare("DELETE FROM team_members WHERE team_id = ? AND user_id = ?").run(teamId, userId);
  db.prepare("UPDATE tasks SET assignee_id = NULL WHERE team_id = ? AND assignee_id = ? AND done = 0").run(teamId, userId);
  db.prepare("DELETE FROM notifications WHERE team_id = ? AND user_id = ?").run(teamId, userId);
  db.prepare("DELETE FROM meet_free WHERE team_id = ? AND user_id = ?").run(teamId, userId);
  if (!listMembers(teamId).length) return closeTeam(teamId);
  const next = students(teamId)[0];
  if (role === "owner" && next) makeOwner(teamId, next.id);
  if (by !== userId) renewCodes(teamId); // 내보낸 사람이 예전 링크로 다시 들어오지 못하게
  // 선생님이 나가면 그 선생님의 수업에서도 빠진다
  db.prepare("UPDATE teams SET class_id = NULL WHERE id = ? AND class_id IN (SELECT id FROM classes WHERE teacher_id = ?)").run(teamId, userId);
  logActivity(teamId, by, by === userId ? "team.leave" : "team.kick", String(userId));
  publish(teamId, { type: "members" });
}

/** 모둠과 그 안의 글, 파일을 모두 지운다. 결제한 적이 있으면 결제 기록만 남긴다 (전자상거래법 5년) */
function closeTeam(teamId: number) {
  for (const f of all<{ stored_name: string; size: number }>("SELECT stored_name, size FROM files WHERE team_id = ?", teamId)) void dropFile(f.stored_name, f.size).catch(() => {});
  fs.rmSync(path.join(UPLOAD_DIR, String(teamId)), { recursive: true, force: true });
  if (!get("SELECT 1 FROM orders WHERE team_id = ? AND status IN ('paid', 'refunded')", teamId)) return db.prepare("DELETE FROM teams WHERE id = ?").run(teamId);
  for (const t of ["docs", "files", "messages", "activity", "tasks", "notifications", "passes", "peer_reviews", "meet_free", "meets"]) db.prepare(`DELETE FROM ${t} WHERE team_id = ?`).run(teamId);
  db.prepare("UPDATE teams SET name = '지운 모둠', description = '', class_id = NULL, share_token = NULL WHERE id = ?").run(teamId);
  renewCodes(teamId);
}

/**
 * 탈퇴. 이름, 이메일, 비밀번호, 나만 보는 글은 바로 지우고, 모둠에 쓴 글은 "탈퇴한 사람"의 것으로 남긴다.
 * 비밀번호는 맨 끝에 지운다. 중간에 멈추면 다시 눌러서 남은 것을 이어서 지울 수 있게.
 */
export function eraseAccount(userId: number) {
  renameSpeaker(userId, get<{ name: string }>("SELECT name FROM users WHERE id = ?", userId)!.name, "");
  for (const t of all<{ team_id: number }>("SELECT team_id FROM team_members WHERE user_id = ?", userId)) leaveTeam(t.team_id, userId);
  db.prepare("UPDATE teams SET class_id = NULL WHERE class_id IN (SELECT id FROM classes WHERE teacher_id = ?)").run(userId);
  db.prepare("DELETE FROM classes WHERE teacher_id = ?").run(userId);
  for (const t of ["sessions", "api_tokens", "notifications", "drills"]) db.prepare(`DELETE FROM ${t} WHERE user_id = ?`).run(userId);
  db.prepare("DELETE FROM peer_reviews WHERE from_id = ?1 OR to_id = ?1").run(userId); // 서로 평가는 쓴 것도 받은 것도
  eraseLearn(userId); // AI 학습에 보낸 것
  db.prepare("UPDATE users SET name = '탈퇴한 사람', email = ?, password_hash = '', career = '', cal_token = NULL WHERE id = ?").run(`gone-${userId}-${randomBytes(4).toString("hex")}`, userId);
}

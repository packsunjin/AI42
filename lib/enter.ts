import "server-only";
import { headers } from "next/headers";
import { safeNext } from "./auth";
import { db, logActivity } from "./db";
import { publish } from "./events";
import { ipOf } from "./limit";
import { onJoin } from "./notify";
import { hasPass, usePass } from "./plan";
import { archivedAt, isMember, teamByCode } from "./teams";

export const SLOW_DOWN = "너무 여러 번 틀렸어요. 10분 뒤에 다시 해 주세요.";
export const clientIp = async () => ipOf(await headers());

/** 초대 코드로 모둠에 들어간다. 못 들어가면 이유(string) */
export function enterTeam(userId: number, code: string): number | string {
  const team = teamByCode(code);
  if (!team) return "초대 코드를 찾을 수 없어요.";
  if (archivedAt(team.id) && !isMember(team.id, userId)) return "학년을 끝낸 모둠이라 새로 들어갈 수 없어요."; // 예전 코드로 남의 지난 글을 보지 못하게
  if (team.role === "teacher" && !hasPass(team.id)) return "이 모둠의 모둠 패스가 끝나서 선생님 코드를 쓸 수 없어요. 모둠장에게 알려 주세요.";
  const { changes } = db.prepare("INSERT OR IGNORE INTO team_members (team_id, user_id, role) VALUES (?, ?, ?)").run(team.id, userId, team.role);
  if (changes) {
    logActivity(team.id, userId, "team.join");
    if (team.role === "teacher") usePass(team.id);
    onJoin(team.id, userId, team.role);
    publish(team.id, { type: "members" });
  }
  return team.id;
}

/** 가입하거나 로그인한 뒤에 갈 곳. 초대 링크(/j/코드)로 왔으면 그 모둠에 바로 들어간다 */
export function onward(userId: number, next: string): string {
  const code = safeNext(next).match(/^\/j\/(\w+)$/)?.[1];
  const id = code && enterTeam(userId, code);
  return typeof id === "number" ? `/teams/${id}` : safeNext(next);
}

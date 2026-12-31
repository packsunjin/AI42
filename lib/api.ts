import "server-only";
import { NextResponse } from "next/server";
import { currentUser, type User } from "./auth";
import { archivedAt, getTeamFor, roleIn, TEACHER_READ_ONLY, type Team } from "./teams";
import { getDoc, type DocRow } from "./docs";

export const jsonError = (status: number, error: string) => NextResponse.json({ error }, { status });

/** 둘러보기는 아무것도 남기지 못한다 */
export const DEMO_READ_ONLY = "둘러보기에서는 읽기만 할 수 있어요.";
export const ARCHIVED_READ_ONLY = "학년을 끝낸 모둠이에요. 읽기만 할 수 있어요.";

/**
 * 쓰기 종류. true: 모둠원만 (선생님·학년 끝낸 모둠·둘러보기는 403).
 * "say": 선생님도 되는 댓글·질문. 학년 끝낸 모둠과 둘러보기만 403
 */
type Write = boolean | "say";

function refuse(user: User, teamId: number, role: string, write: Write): NextResponse | null {
  if (!write) return null;
  if (user.demo) return jsonError(403, DEMO_READ_ONLY);
  if (write === "say") return archivedAt(teamId) ? jsonError(403, ARCHIVED_READ_ONLY) : null;
  return role === "teacher" ? jsonError(403, TEACHER_READ_ONLY) : null;
}

/**
 * 로그인한 사용자와 그 사람이 속한 팀을 찾는다. 실패하면 에러 응답.
 * write = true 면 쓰기 요청이라서 선생님(읽기 전용)은 403.
 */
export async function teamContext(
  teamIdParam: string,
  write: Write = false,
): Promise<{ user: User; team: Team } | { error: NextResponse }> {
  const user = await currentUser();
  if (!user) return { error: jsonError(401, "로그인이 풀렸어요. 다시 로그인해 주세요.") };
  const team = getTeamFor(Number(teamIdParam), user.id);
  if (!team) return { error: jsonError(404, "모둠을 찾을 수 없어요.") };
  const no = refuse(user, team.id, roleIn(team.id, user.id) ?? "", write);
  if (no) return { error: no };
  return { user, team };
}

/** Resolve the signed-in user and a document in one of their teams, or an error response. */
export async function docContext(
  docIdParam: string,
  write: Write = false,
): Promise<{ user: User; doc: DocRow } | { error: NextResponse }> {
  const user = await currentUser();
  if (!user) return { error: jsonError(401, "로그인이 풀렸어요. 다시 로그인해 주세요.") };
  const doc = getDoc(Number(docIdParam));
  const role = doc ? roleIn(doc.team_id, user.id) : null;
  if (!doc || !role) return { error: jsonError(404, "보고서를 찾을 수 없어요.") };
  const no = refuse(user, doc.team_id, role, write);
  if (no) return { error: no };
  return { user, doc };
}

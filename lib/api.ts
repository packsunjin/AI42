import "server-only";
import { NextResponse } from "next/server";
import { currentUser, type User } from "./auth";
import { getTeamFor, roleIn, TEACHER_READ_ONLY, type Team } from "./teams";
import { getDoc, type DocRow } from "./docs";

export const jsonError = (status: number, error: string) => NextResponse.json({ error }, { status });

/**
 * 로그인한 사용자와 그 사람이 속한 팀을 찾는다. 실패하면 에러 응답.
 * write = true 면 쓰기 요청이라서 선생님(읽기 전용)은 403.
 */
export async function teamContext(
  teamIdParam: string,
  write = false,
): Promise<{ user: User; team: Team } | { error: NextResponse }> {
  const user = await currentUser();
  if (!user) return { error: jsonError(401, "로그인이 필요해요.") };
  const team = getTeamFor(Number(teamIdParam), user.id);
  if (!team) return { error: jsonError(404, "팀을 찾을 수 없어요.") };
  if (write && roleIn(team.id, user.id) === "teacher") return { error: jsonError(403, TEACHER_READ_ONLY) };
  return { user, team };
}

/** Resolve the signed-in user and a document in one of their teams, or an error response. */
export async function docContext(
  docIdParam: string,
  write = false,
): Promise<{ user: User; doc: DocRow } | { error: NextResponse }> {
  const user = await currentUser();
  if (!user) return { error: jsonError(401, "로그인이 필요해요.") };
  const doc = getDoc(Number(docIdParam));
  const role = doc ? roleIn(doc.team_id, user.id) : null;
  if (!doc || !role) return { error: jsonError(404, "문서를 찾을 수 없어요.") };
  if (write && role === "teacher") return { error: jsonError(403, TEACHER_READ_ONLY) };
  return { user, doc };
}

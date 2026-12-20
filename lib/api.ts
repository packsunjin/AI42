import "server-only";
import { NextResponse } from "next/server";
import { currentUser, type User } from "./auth";
import { getTeamFor, isMember, type Team } from "./teams";
import { getDoc, type DocRow } from "./docs";

export const jsonError = (status: number, error: string) => NextResponse.json({ error }, { status });

/** Resolve the signed-in user and a team they belong to, or an error response. */
export async function teamContext(
  teamIdParam: string,
): Promise<{ user: User; team: Team } | { error: NextResponse }> {
  const user = await currentUser();
  if (!user) return { error: jsonError(401, "로그인이 필요해요.") };
  const team = getTeamFor(Number(teamIdParam), user.id);
  if (!team) return { error: jsonError(404, "팀을 찾을 수 없어요.") };
  return { user, team };
}

/** Resolve the signed-in user and a document in one of their teams, or an error response. */
export async function docContext(
  docIdParam: string,
): Promise<{ user: User; doc: DocRow } | { error: NextResponse }> {
  const user = await currentUser();
  if (!user) return { error: jsonError(401, "로그인이 필요해요.") };
  const doc = getDoc(Number(docIdParam));
  if (!doc || !isMember(doc.team_id, user.id)) return { error: jsonError(404, "문서를 찾을 수 없어요.") };
  return { user, doc };
}

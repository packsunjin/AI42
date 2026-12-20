import "server-only";
import { NextResponse } from "next/server";
import { currentUser, type User } from "./auth";
import { getTeamFor, type Team } from "./teams";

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

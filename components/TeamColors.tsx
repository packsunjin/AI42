import { teamColors } from "./Avatar";
import { currentUser } from "@/lib/auth";
import { isMember, listMembers } from "@/lib/teams";

/** 이 모둠의 화면에서는 사람마다 색이 겹치지 않게 (components/Avatar.tsx) */
export default async function TeamColors({ teamId }: { teamId?: number }) {
  const user = await currentUser();
  if (!teamId || !user || !isMember(teamId, user.id)) return null;
  const names = listMembers(teamId).sort((a, b) => Number(a.role === "teacher") - Number(b.role === "teacher")).map((m) => m.name);
  const css = Object.entries(teamColors(names)).map(([k, v]) => `${k}:${v}`);
  return <style>{`:root{${css.join(";")}}`}</style>;
}

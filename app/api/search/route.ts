import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { all } from "@/lib/db";
import { search } from "@/lib/search";
import { jsonError } from "@/lib/api";

export const dynamic = "force-dynamic";

/** 찾기 창(Ctrl+K): q 가 있으면 찾은 것, 없으면 최근 문서 */
export async function GET(req: Request) {
  const user = await currentUser();
  if (!user) return jsonError(401, "로그인이 풀렸어요. 다시 로그인해 주세요.");
  const q = (new URL(req.url).searchParams.get("q") ?? "").replace(/\s+/g, " ").trim().slice(0, 50);
  if (q) {
    // 종류마다 5개까지
    const n: Record<string, number> = {};
    const hits = search(user.id, q).filter((h) => (n[h.kind] = (n[h.kind] ?? 0) + 1) <= 5);
    return NextResponse.json({ hits });
  }
  const recent = all<{ id: number; title: string; team: string }>(
    `SELECT d.id, d.title, t.name team FROM docs d JOIN teams t ON t.id = d.team_id
     JOIN team_members m ON m.team_id = d.team_id AND m.user_id = ? WHERE d.deleted_at IS NULL ORDER BY d.updated_at DESC LIMIT 5`,
    user.id,
  ).map((d) => ({ kind: "최근", title: d.title, text: "", link: `/docs/${d.id}`, team: d.team }));
  return NextResponse.json({ hits: recent });
}

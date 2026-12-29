import { currentUser } from "@/lib/auth";
import { roleIn } from "@/lib/teams";
import { getDoc } from "@/lib/docs";
import { originsAt } from "@/lib/origin";
import { originData } from "../data";

export const dynamic = "force-dynamic";

/** 고른 글에 걸친 문장들의 근거. ?q=고른 글 */
export async function GET(req: Request, { params }: { params: Promise<{ docId: string }> }) {
  const user = await currentUser();
  const doc = getDoc(Number((await params).docId));
  if (!user || !doc || !roleIn(doc.team_id, user.id)) return Response.json({ error: "없는 문서예요." }, { status: 404 });
  const q = (new URL(req.url).searchParams.get("q") ?? "").slice(0, 2000);
  const { text, origins } = originData(doc);
  return Response.json({ origins: originsAt(origins, text, q) });
}

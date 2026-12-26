import { NextResponse } from "next/server";
import { docContext, jsonError } from "@/lib/api";
import { drillCounts, saveDrill } from "@/lib/drills";

/** 질문 하나를 연습한 것을 남긴다: { qid, question, answer, ok, seconds }. 모둠원마다 말할 수 있는 질문 수를 돌려준다 */
export async function POST(req: Request, { params }: { params: Promise<{ docId: string }> }) {
  const ctx = await docContext((await params).docId, true);
  if ("error" in ctx) return ctx.error;
  if (!saveDrill(ctx.doc.id, ctx.user.id, (await req.json().catch(() => ({}))) ?? {})) return jsonError(400, "연습 기록을 저장하지 못했어요.");
  return NextResponse.json({ counts: drillCounts(ctx.doc.id) });
}

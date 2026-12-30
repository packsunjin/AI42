import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { docContext, jsonError } from "@/lib/api";
import { followUps, makeFollowUp } from "@/lib/followUp";

type Params = { params: Promise<{ docId: string }> };

/** 이 보고서에서 이어 갈 주제 2~3개: { prev, ideas } */
export async function GET(_req: Request, { params }: Params) {
  const ctx = await docContext((await params).docId);
  if ("error" in ctx) return ctx.error;
  return NextResponse.json(followUps(ctx.doc, ctx.user.career));
}

/** 이어서 보고서 만들기: { i, title? } → { id } — 학생만 */
export async function POST(req: Request, { params }: Params) {
  const ctx = await docContext((await params).docId, true);
  if ("error" in ctx) return ctx.error;
  const data = await req.json().catch(() => null);
  const res = makeFollowUp(ctx.doc, ctx.user.id, ctx.user.career, Number(data?.i), String(data?.title ?? ""));
  if (typeof res === "string") return jsonError(400, res);
  revalidatePath(`/teams/${ctx.doc.team_id}`);
  revalidatePath("/story");
  return NextResponse.json({ id: res });
}

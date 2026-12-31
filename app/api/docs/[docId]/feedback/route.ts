import { NextResponse } from "next/server";
import { docContext, jsonError } from "@/lib/api";
import { feedbackList, markFeedback } from "@/lib/feedbackTrack";

type Params = { params: Promise<{ docId: string }> };

/** 피드백 반영 목록: { total, done, skip, items } (items 마다 before / now 로 전후 비교) */
export async function GET(_req: Request, { params }: Params) {
  const ctx = await docContext((await params).docId);
  if ("error" in ctx) return ctx.error;
  return NextResponse.json(feedbackList(ctx.doc.id));
}

/** 반영 표시: { id, state: "done" | "skip" | "open", reason? } — 학생만 */
export async function POST(req: Request, { params }: Params) {
  const ctx = await docContext((await params).docId, true);
  if ("error" in ctx) return ctx.error;
  const data = await req.json().catch(() => null);
  const err = markFeedback(ctx.doc, ctx.user.id, Number(data?.id), String(data?.state ?? ""), String(data?.reason ?? ""));
  if (err) return jsonError(400, err);
  return NextResponse.json(feedbackList(ctx.doc.id));
}

import { NextResponse } from "next/server";
import { docContext } from "@/lib/api";
import { listSubmissions, submissionSummary, submit } from "@/lib/submission";

type P = { params: Promise<{ docId: string }> };

/** 제출 기록과 마지막 제출 뒤 고친 곳 수 */
export async function GET(_req: Request, { params }: P) {
  const ctx = await docContext((await params).docId);
  if ("error" in ctx) return ctx.error;
  return NextResponse.json({ list: listSubmissions(ctx.doc.id), last: submissionSummary(ctx.doc.id) });
}

/** 지금 글을 제출본으로 남긴다. 다시 내도 앞선 제출본은 그대로 */
export async function POST(_req: Request, { params }: P) {
  const ctx = await docContext((await params).docId, true);
  if ("error" in ctx) return ctx.error;
  const id = submit(ctx.doc.id, ctx.user.id);
  return NextResponse.json({ id, last: submissionSummary(ctx.doc.id) });
}

import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { addComment } from "@/lib/collab";
import { docContext, jsonError } from "@/lib/api";
import { listComments } from "@/lib/docs";
import { publish } from "@/lib/events";

type Params = { params: Promise<{ docId: string }> };

export async function GET(_req: Request, { params }: Params) {
  const ctx = await docContext((await params).docId);
  if ("error" in ctx) return ctx.error;
  return NextResponse.json({ comments: listComments(ctx.doc.id) });
}

/** 댓글 달기: { body, quote? } — 선생님도 피드백 댓글을 달 수 있다 */
export async function POST(req: Request, { params }: Params) {
  const ctx = await docContext((await params).docId, "say");
  if ("error" in ctx) return ctx.error;
  const data = await req.json().catch(() => null);
  const res = addComment(ctx.doc, ctx.user.id, String(data?.body ?? ""), String(data?.quote ?? ""), false);
  if (typeof res === "string") return jsonError(400, res);
  return NextResponse.json(res, { status: 201 });
}

/** 해결 표시 바꾸기: { id, resolved } — 팀원 누구나 */
export async function PATCH(req: Request, { params }: Params) {
  const ctx = await docContext((await params).docId, true);
  if ("error" in ctx) return ctx.error;
  const data = await req.json().catch(() => null);
  const res = db
    .prepare("UPDATE comments SET resolved = ? WHERE id = ? AND doc_id = ?")
    .run(data?.resolved ? 1 : 0, Number(data?.id), ctx.doc.id);
  if (res.changes === 0) return jsonError(404, "댓글을 찾을 수 없어요.");
  publish(ctx.doc.team_id, { type: "comments", docId: ctx.doc.id });
  return NextResponse.json({ ok: true });
}

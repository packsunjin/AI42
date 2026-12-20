import { NextResponse } from "next/server";
import { db, logActivity } from "@/lib/db";
import { docContext, jsonError } from "@/lib/api";
import { listComments } from "@/lib/docs";
import { publish } from "@/lib/events";

type Params = { params: Promise<{ docId: string }> };

export async function GET(_req: Request, { params }: Params) {
  const ctx = await docContext((await params).docId);
  if ("error" in ctx) return ctx.error;
  return NextResponse.json({ comments: listComments(ctx.doc.id) });
}

/** 댓글 달기: { body, quote? } */
export async function POST(req: Request, { params }: Params) {
  const ctx = await docContext((await params).docId);
  if ("error" in ctx) return ctx.error;
  const data = await req.json().catch(() => null);
  const body = typeof data?.body === "string" ? data.body.trim() : "";
  const quote = typeof data?.quote === "string" ? data.quote.slice(0, 300) : "";
  if (!body || body.length > 2000) return jsonError(400, "댓글을 1~2000자로 써 주세요.");

  db.prepare("INSERT INTO comments (doc_id, user_id, quote, body) VALUES (?, ?, ?, ?)").run(
    ctx.doc.id,
    ctx.user.id,
    quote,
    body,
  );
  logActivity(ctx.doc.team_id, ctx.user.id, "comment", ctx.doc.title);
  publish(ctx.doc.team_id, { type: "comments", docId: ctx.doc.id });
  return NextResponse.json({ ok: true }, { status: 201 });
}

/** 해결 표시 바꾸기: { id, resolved } — 팀원 누구나 */
export async function PATCH(req: Request, { params }: Params) {
  const ctx = await docContext((await params).docId);
  if ("error" in ctx) return ctx.error;
  const data = await req.json().catch(() => null);
  const res = db
    .prepare("UPDATE comments SET resolved = ? WHERE id = ? AND doc_id = ?")
    .run(data?.resolved ? 1 : 0, Number(data?.id), ctx.doc.id);
  if (res.changes === 0) return jsonError(404, "댓글을 찾을 수 없어요.");
  publish(ctx.doc.team_id, { type: "comments", docId: ctx.doc.id });
  return NextResponse.json({ ok: true });
}

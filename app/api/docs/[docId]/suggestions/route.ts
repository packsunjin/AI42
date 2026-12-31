import { NextResponse } from "next/server";
import { docContext, jsonError } from "@/lib/api";
import { addSuggestion, decideSuggestion, listSuggestions } from "@/lib/collab";
import { hasPass, serverAiEnabled } from "@/lib/plan";

type Params = { params: Promise<{ docId: string }> };

export async function GET(_req: Request, { params }: Params) {
  const ctx = await docContext((await params).docId);
  if ("error" in ctx) return ctx.error;
  return NextResponse.json({ suggestions: listSuggestions(ctx.doc.id) });
}

/**
 * 내장 AI 패널이 받은 제안을 올린다: { find, replace, reason }
 * accept: true 면 바로 넣는다. 빈 곳 찾기에서 학생이 미리 보고 "넣기"를 누른 문장이다.
 */
export async function POST(req: Request, { params }: Params) {
  const ctx = await docContext((await params).docId, true);
  if ("error" in ctx) return ctx.error;
  const d = await req.json().catch(() => null);
  const accept = d?.accept === true;
  const res = addSuggestion(ctx.doc, ctx.user.id, String(d?.find ?? ""), String(d?.replace ?? ""), String(d?.reason ?? ""), {
    request: String(d?.request ?? ""),
    via: accept && serverAiEnabled() && hasPass(ctx.doc.team_id) ? "글자리 AI (Claude)" : "내 키 (Claude)",
    quiet: accept,
  });
  if (typeof res === "string") return jsonError(400, res);
  if (accept) {
    const put = decideSuggestion(ctx.doc, res.id, ctx.user.id, true);
    if (typeof put === "string") return jsonError(409, put);
  }
  return NextResponse.json(res, { status: 201 });
}

/** 수락/거절: { id, accept: boolean } */
export async function PATCH(req: Request, { params }: Params) {
  const ctx = await docContext((await params).docId, true);
  if ("error" in ctx) return ctx.error;
  const d = await req.json().catch(() => null);
  const res = decideSuggestion(ctx.doc, Number(d?.id), ctx.user.id, d?.accept === true);
  if (typeof res === "string") return jsonError(409, res);
  return NextResponse.json(res);
}

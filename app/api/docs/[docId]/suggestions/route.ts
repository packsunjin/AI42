import { NextResponse } from "next/server";
import { docContext, jsonError } from "@/lib/api";
import { addSuggestion, decideSuggestion, listSuggestions } from "@/lib/collab";

type Params = { params: Promise<{ docId: string }> };

export async function GET(_req: Request, { params }: Params) {
  const ctx = await docContext((await params).docId);
  if ("error" in ctx) return ctx.error;
  return NextResponse.json({ suggestions: listSuggestions(ctx.doc.id) });
}

/** 내장 AI 패널이 받은 제안을 올린다: { find, replace, reason } */
export async function POST(req: Request, { params }: Params) {
  const ctx = await docContext((await params).docId, true);
  if ("error" in ctx) return ctx.error;
  const d = await req.json().catch(() => null);
  const res = addSuggestion(ctx.doc, ctx.user.id, String(d?.find ?? ""), String(d?.replace ?? ""), String(d?.reason ?? ""), {
    request: String(d?.request ?? ""),
    via: "내 키 (Claude)",
  });
  if (typeof res === "string") return jsonError(400, res);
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

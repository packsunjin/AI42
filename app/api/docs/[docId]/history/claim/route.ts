import { NextResponse } from "next/server";
import { docContext, jsonError } from "@/lib/api";
import { claimsOf, setClaim } from "@/lib/sectionClaimDb";

/** 칸 맡기: { cell, on: 맡기/내려놓기, force: 남이 맡은 칸을 넘겨받기 } */
export async function POST(req: Request, { params }: { params: Promise<{ docId: string }> }) {
  const ctx = await docContext((await params).docId, true);
  if ("error" in ctx) return ctx.error;
  const body = await req.json().catch(() => null);
  const cell = typeof body?.cell === "string" ? body.cell.trim() : "";
  if (!cell) return jsonError(400, "맡을 칸을 골라 주세요.");
  const err = setClaim(ctx.doc.id, ctx.user.id, cell, body.on !== false, body.force === true);
  if (err) return jsonError(409, err);
  return NextResponse.json({ claims: claimsOf(ctx.doc.id) });
}

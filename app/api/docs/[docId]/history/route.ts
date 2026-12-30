import { NextResponse } from "next/server";
import { docContext, jsonError } from "@/lib/api";
import { restoreCell, timeline } from "@/lib/history";
import { docText } from "@/lib/docs";
import { bodyOf, cellsOf } from "@/lib/sectionClaim";
import { publish } from "@/lib/events";
import { toB64 } from "@/lib/b64";

type P = { params: Promise<{ docId: string }> };

/** 한 칸의 고친 기록: ?cell=칸 이름 → { steps (최근 것부터), now: 지금 칸 글 } */
export async function GET(req: Request, { params }: P) {
  const ctx = await docContext((await params).docId);
  if ("error" in ctx) return ctx.error;
  const key = new URL(req.url).searchParams.get("cell") ?? "";
  const text = docText(ctx.doc.id);
  const c = cellsOf(text).find((x) => x.key === key);
  return NextResponse.json({ steps: timeline(ctx.doc.id, key), now: c ? bodyOf(text, c) : null });
}

/** 칸 하나를 예전 글로: { cell, id } */
export async function POST(req: Request, { params }: P) {
  const ctx = await docContext((await params).docId, true);
  if ("error" in ctx) return ctx.error;
  const body = await req.json().catch(() => null);
  const key = typeof body?.cell === "string" ? body.cell : "";
  const id = typeof body?.id === "string" ? body.id : "";
  if (!key || !id) return jsonError(400, "되돌릴 칸을 골라 주세요.");
  const r = restoreCell(ctx.doc.id, ctx.user.id, key, id);
  if (typeof r === "string") return jsonError(409, r);
  publish(ctx.doc.team_id, { type: "doc", docId: ctx.doc.id, update: toB64(r) });
  return NextResponse.json({ ok: true });
}

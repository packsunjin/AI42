import { NextResponse } from "next/server";
import { docContext, jsonError } from "@/lib/api";
import { answer, propose, roleView } from "@/lib/roleSplit";

/** 역할 나누기 보기 */
export async function GET(_: Request, { params }: { params: Promise<{ docId: string }> }) {
  const ctx = await docContext((await params).docId);
  if ("error" in ctx) return ctx.error;
  return NextResponse.json(roleView(ctx.doc));
}

/** { do: "propose", plan: [{ cell, userId }] } 제안 올리기, { do: "ok" | "no", cell } 받은 칸 맡기 / 다른 칸 원하기 */
export async function POST(req: Request, { params }: { params: Promise<{ docId: string }> }) {
  const ctx = await docContext((await params).docId, true);
  if ("error" in ctx) return ctx.error;
  const b = await req.json().catch(() => null);
  let err: string | null = "잘못된 요청이에요.";
  if (b?.do === "propose" && Array.isArray(b.plan)) {
    const plan = b.plan
      .filter((p: unknown): p is { cell: string; userId: number } => typeof (p as { cell?: unknown })?.cell === "string" && Number.isInteger((p as { userId?: unknown })?.userId))
      .slice(0, 60);
    err = propose(ctx.doc, ctx.user.id, plan);
  } else if ((b?.do === "ok" || b?.do === "no") && typeof b.cell === "string") {
    err = answer(ctx.doc, ctx.user.id, b.cell, b.do === "ok");
  }
  if (err) return jsonError(409, err);
  return NextResponse.json(roleView(ctx.doc));
}

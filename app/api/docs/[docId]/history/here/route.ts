import { NextResponse } from "next/server";
import { docContext } from "@/lib/api";
import { claimsOf, hereList, markHere } from "@/lib/sectionClaimDb";
import { snapshot } from "@/lib/history";
import { roleIn } from "@/lib/teams";

type P = { params: Promise<{ docId: string }> };

const out = (docId: number) => NextResponse.json({ here: hereList(docId), claims: claimsOf(docId) });

/** 누가 어느 칸에 있고 누가 어느 칸을 맡았나 */
export async function GET(_req: Request, { params }: P) {
  const ctx = await docContext((await params).docId);
  if ("error" in ctx) return ctx.error;
  return out(ctx.doc.id);
}

/** 나 지금 이 칸에 있어요: { cell: 칸 이름 | null }. 이때 바뀐 칸 글을 기록에 남긴다 */
export async function POST(req: Request, { params }: P) {
  const ctx = await docContext((await params).docId);
  if ("error" in ctx) return ctx.error;
  const body = await req.json().catch(() => null);
  const cell = typeof body?.cell === "string" && body.cell ? body.cell : null;
  const writer = roleIn(ctx.doc.team_id, ctx.user.id) !== "teacher";
  if (writer) markHere(ctx.doc.id, ctx.user, cell);
  if (writer && cell !== null) {
    try {
      snapshot(ctx.doc.id, ctx.user.id, hereList(ctx.doc.id));
    } catch {} // 기록은 못 남겨도 자리는 알려 준다
  }
  return out(ctx.doc.id);
}

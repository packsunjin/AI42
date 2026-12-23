import { NextResponse } from "next/server";
import { docContext } from "@/lib/api";
import { closeCode, moveShow, openCode, showOf } from "@/lib/deckStore";

type Ctx = { params: Promise<{ docId: string }> };

/** 지금 몇째 장인지, 시작한 지 얼마나 됐는지 */
export async function GET(_req: Request, { params }: Ctx) {
  const ctx = await docContext((await params).docId);
  return "error" in ctx ? ctx.error : NextResponse.json(showOf(ctx.doc.id));
}

/** 넘기기 { n }, 시간 재기 { run }, 교실 컴퓨터에 띄울 숫자 받기 { code: true }와 닫기 { code: false } */
export async function POST(req: Request, { params }: Ctx) {
  const ctx = await docContext((await params).docId, true);
  if ("error" in ctx) return ctx.error;
  const x = (await req.json().catch(() => ({}))) ?? {};
  if (x.code === true) return NextResponse.json(openCode(ctx.doc.id, ctx.user.id));
  if (x.code === false) closeCode(ctx.doc.id);
  return NextResponse.json(moveShow(ctx.doc, x, String(x.from ?? "").slice(0, 40)));
}

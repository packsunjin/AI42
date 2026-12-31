import { NextResponse } from "next/server";
import { deckOfDoc, moveShow, publicDeck, showOf } from "@/lib/deckStore";
import { codeContext } from "@/lib/showCode";
import { jsonError } from "@/lib/api";

type Ctx = { params: Promise<{ code: string }> };

/** 교실 컴퓨터: 로그인 없이 숫자로 연 발표 */
export async function GET(req: Request, { params }: Ctx) {
  const ctx = codeContext(req.headers, (await params).code);
  if ("error" in ctx) return ctx.error;
  const deck = deckOfDoc(ctx.doc.id);
  return deck ? NextResponse.json({ deck: publicDeck(deck), ...showOf(ctx.doc.id) }) : jsonError(404, "발표가 없어요.");
}

/** 교실 컴퓨터의 키보드로 넘긴 것을 휴대폰에도 알린다 */
export async function POST(req: Request, { params }: Ctx) {
  const ctx = codeContext(req.headers, (await params).code);
  if ("error" in ctx) return ctx.error;
  const x = (await req.json().catch(() => ({}))) ?? {};
  return NextResponse.json(moveShow(ctx.doc, { n: x.n }, String(x.from ?? "").slice(0, 40)));
}

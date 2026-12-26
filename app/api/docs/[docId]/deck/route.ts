import { NextResponse } from "next/server";
import { docContext, jsonError } from "@/lib/api";
import { readDeck, readPatch } from "@/lib/deck";
import { changeDeck, deckOfDoc, makeDeck } from "@/lib/deckStore";
import { logActivity } from "@/lib/db";

type Ctx = { params: Promise<{ docId: string }> };
const from = (req: Request) => (req.headers.get("x-from") ?? "").slice(0, 40);

export async function GET(_req: Request, { params }: Ctx) {
  const ctx = await docContext((await params).docId);
  if ("error" in ctx) return ctx.error;
  return NextResponse.json({ deck: deckOfDoc(ctx.doc.id) });
}

/** 발표 처음 만들기 */
export async function POST(req: Request, { params }: Ctx) {
  const ctx = await docContext((await params).docId, true);
  if ("error" in ctx) return ctx.error;
  const deck = readDeck(await req.json().catch(() => null));
  if (!deck?.slides.length) return jsonError(400, "발표로 만들 글이 없어요.");
  if (!deckOfDoc(ctx.doc.id)) logActivity(ctx.doc.team_id, ctx.user.id, "deck.make", ctx.doc.title);
  return NextResponse.json({ deck: makeDeck(ctx.doc, deck, from(req)) });
}

/** 바뀐 장만 받아서 합친다 */
export async function PATCH(req: Request, { params }: Ctx) {
  const ctx = await docContext((await params).docId, true);
  if ("error" in ctx) return ctx.error;
  const deck = changeDeck(ctx.doc, readPatch(await req.json().catch(() => null)), from(req));
  return deck ? NextResponse.json({ deck }) : jsonError(404, "아직 발표를 만들지 않았어요.");
}

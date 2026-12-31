import { NextResponse } from "next/server";
import { docContext, jsonError } from "@/lib/api";
import { roleIn } from "@/lib/teams";
import { answerTalk, askTalk, dropTalk, talkQuestions } from "@/lib/talkStore";

/* 발표 청중 질문. 묻기는 선생님도, 답하기는 모둠원만 */
type Ctx = { params: Promise<{ docId: string }> };
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

export async function GET(_req: Request, { params }: Ctx) {
  const ctx = await docContext((await params).docId);
  if ("error" in ctx) return ctx.error;
  return NextResponse.json({ questions: talkQuestions(ctx.doc.id) });
}

export async function POST(req: Request, { params }: Ctx) {
  const ctx = await docContext((await params).docId, "say");
  if ("error" in ctx) return ctx.error;
  const x = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const text = str(x.text);
  if (!text || !str(x.slide)) return jsonError(400, "질문을 적어 주세요.");
  askTalk(ctx.doc, ctx.user.id, str(x.slide), str(x.title), text);
  return NextResponse.json({ questions: talkQuestions(ctx.doc.id) });
}

export async function PATCH(req: Request, { params }: Ctx) {
  const ctx = await docContext((await params).docId, true);
  if ("error" in ctx) return ctx.error;
  const x = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  if (!answerTalk(ctx.doc, ctx.user.id, Number(x.id), str(x.answer))) return jsonError(404, "질문을 찾을 수 없어요.");
  return NextResponse.json({ questions: talkQuestions(ctx.doc.id) });
}

export async function DELETE(req: Request, { params }: Ctx) {
  const ctx = await docContext((await params).docId, "say");
  if ("error" in ctx) return ctx.error;
  const id = Number(new URL(req.url).searchParams.get("id"));
  if (!dropTalk(ctx.doc, ctx.user.id, id, roleIn(ctx.doc.team_id, ctx.user.id) !== "teacher")) return jsonError(404, "지울 수 없는 질문이에요.");
  return NextResponse.json({ questions: talkQuestions(ctx.doc.id) });
}

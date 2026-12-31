import { NextResponse } from "next/server";
import { docContext, jsonError } from "@/lib/api";
import { addLabNote, labNotes, removeLabNote } from "@/lib/labLog";
import { AT, splitValue, stamp } from "@/lib/labNote";
import { packTrials, stats, unpackTrials } from "@/lib/measure";

type P = { params: Promise<{ docId: string }> };
const line = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/[\t\r\n]+/g, " ").trim().slice(0, n) : "");

/** 실험 일지 (lib/labLog.ts). 선생님은 보기만 */
export async function GET(_req: Request, { params }: P) {
  const ctx = await docContext((await params).docId);
  if ("error" in ctx) return ctx.error;
  return NextResponse.json({ notes: labNotes(ctx.doc.id) });
}

export async function POST(req: Request, { params }: P) {
  const ctx = await docContext((await params).docId, true);
  if ("error" in ctx) return ctx.error;
  const b = await req.json().catch(() => ({}));
  const memo = line(b.memo, 200);
  const [typed, unit] = splitValue(line(b.value, 30), line(b.unit, 20));
  const packed = packTrials(unpackTrials(line(b.trials, 200))); // 3번 재기: 값은 서버가 다시 낸 평균
  const avg = stats(unpackTrials(packed));
  const value = avg ? avg.mean : typed;
  const trials = avg ? packed : "";
  const key = line(b.key, 40);
  const photo = line(b.photo, 80).replace(/[\\/]/g, "");
  if (!memo && !value && !photo) return jsonError(400, "메모나 수치를 적어 주세요.");
  if (labNotes(ctx.doc.id).length >= 300) return jsonError(400, "일지는 보고서 하나에 300줄까지예요.");
  const at = typeof b.at === "string" && AT.test(b.at) ? b.at : stamp();
  const id = addLabNote(ctx.doc.id, ctx.user.id, { at, memo, value, unit, photo, trials, key });
  return NextResponse.json({ id, notes: labNotes(ctx.doc.id) });
}

export async function DELETE(req: Request, { params }: P) {
  const ctx = await docContext((await params).docId, true);
  if ("error" in ctx) return ctx.error;
  const id = Number(new URL(req.url).searchParams.get("id"));
  if (!removeLabNote(ctx.doc.id, ctx.user.id, id)) return jsonError(404, "내가 적은 줄만 지울 수 있어요.");
  return NextResponse.json({ notes: labNotes(ctx.doc.id) });
}

import { NextResponse } from "next/server";
import { docContext, jsonError } from "@/lib/api";
import { docText } from "@/lib/docs";
import { tooMany } from "@/lib/limit";
import { sourcesOf } from "@/lib/sources";
import { checkSources } from "@/lib/sourceCheck";

export const maxDuration = 60;

/** 문서에 적은 출처 주소를 열어 본다 (lib/sourceCheck.ts). 선생님도 쓸 수 있다. 한 사람이 10분에 10번, 한 번에 20개까지 */
export async function POST(_req: Request, { params }: { params: Promise<{ docId: string }> }) {
  const ctx = await docContext((await params).docId);
  if ("error" in ctx) return ctx.error;
  const all = sourcesOf(docText(ctx.doc.id)).filter((s) => !s.status);
  if (!all.length) return NextResponse.json({ results: [], more: 0 });
  if (tooMany(`sources:${ctx.user.id}`, 10, 10)) return jsonError(429, "너무 자주 확인했어요. 10분 뒤에 다시 해 주세요.");
  return NextResponse.json({ results: await checkSources(all.slice(0, 20)), more: Math.max(0, all.length - 20) });
}

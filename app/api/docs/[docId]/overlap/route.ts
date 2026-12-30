import { NextResponse } from "next/server";
import { docContext } from "@/lib/api";
import { docOverlap } from "@/lib/overlap";
import { careersOf } from "@/lib/topics";

type Params = { params: Promise<{ docId: string }> };

/** 같은 반 다른 모둠의 비슷한 주제 (제목만)와 다르게 갈 길 */
export async function GET(_: Request, { params }: Params) {
  const ctx = await docContext((await params).docId);
  if ("error" in ctx) return ctx.error;
  return NextResponse.json(docOverlap(ctx.doc.id, careersOf(ctx.user.career)[0] ?? ""));
}

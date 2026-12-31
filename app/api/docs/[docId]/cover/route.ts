import { NextResponse } from "next/server";
import { docContext } from "@/lib/api";
import { saveCover } from "@/lib/cover";
import { readCover } from "@/lib/paper";

/** 완성본의 제목, 이름, 글꼴 저장 */
export async function PUT(req: Request, { params }: { params: Promise<{ docId: string }> }) {
  const ctx = await docContext((await params).docId, true);
  if ("error" in ctx) return ctx.error;
  saveCover(ctx.doc.id, readCover(await req.json().catch(() => null)));
  return NextResponse.json({ ok: true });
}

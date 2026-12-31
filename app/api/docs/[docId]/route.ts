import { NextResponse } from "next/server";
import { docContext, jsonError } from "@/lib/api";
import { applyEdit, docState } from "@/lib/docs";
import { fromB64, toB64 } from "@/lib/b64";
import { publish } from "@/lib/events";

const MAX_UPDATE = 1024 * 1024; // base64 1MB

/** 문서 전체 상태 (다시 연결됐을 때 빠진 편집을 채우는 데 쓴다) */
export async function GET(_req: Request, { params }: { params: Promise<{ docId: string }> }) {
  const ctx = await docContext((await params).docId);
  if ("error" in ctx) return ctx.error;
  return NextResponse.json({ state: toB64(docState(ctx.doc.id)) });
}

/** 편집 보내기: { update: base64 Yjs 업데이트, mine?: 서버가 잃은 글을 되살릴 때 그중 내가 쓴 편집기 번호들 } */
export async function POST(req: Request, { params }: { params: Promise<{ docId: string }> }) {
  const ctx = await docContext((await params).docId, true);
  if ("error" in ctx) return ctx.error;

  const body = await req.json().catch(() => null);
  const update = typeof body?.update === "string" ? body.update : "";
  if (!update || update.length > MAX_UPDATE) return jsonError(400, "고친 내용을 저장하지 못했어요. 새로고침해 주세요.");
  const mine = Array.isArray(body.mine) ? (body.mine as unknown[]).filter((n): n is number => Number.isSafeInteger(n)).slice(-200) : undefined;
  try {
    applyEdit(ctx.doc.id, ctx.user.id, fromB64(update), mine);
  } catch {
    return jsonError(400, "고친 내용을 저장하지 못했어요. 새로고침해 주세요.");
  }
  publish(ctx.doc.team_id, { type: "doc", docId: ctx.doc.id, update });
  return NextResponse.json({ ok: true });
}

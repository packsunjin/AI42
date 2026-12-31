import { NextResponse } from "next/server";
import { docContext, jsonError } from "@/lib/api";
import { applyReplace, docText, saveVersion } from "@/lib/docs";
import { get } from "@/lib/db";
import { publish } from "@/lib/events";
import { toB64 } from "@/lib/b64";
import { BLANK, polishOf, stagesOf } from "@/lib/polishRules";
import { cellAt, cellsOf } from "@/lib/sectionClaim";
import { claimsOf } from "@/lib/sectionClaimDb";

type P = { params: Promise<{ docId: string }> };

const now = (docId: number) => {
  const text = docText(docId);
  return { ...polishOf(text), stages: stagesOf(text) };
};

/** 약한 문장 목록: { weak, total, stages } */
export async function GET(_req: Request, { params }: P) {
  const ctx = await docContext((await params).docId);
  if ("error" in ctx) return ctx.error;
  return NextResponse.json(now(ctx.doc.id));
}

/** 문장 하나를 고친 글로: { find, next }. 고치기 전 글은 버전 기록에 (10분에 한 번) */
export async function POST(req: Request, { params }: P) {
  const ctx = await docContext((await params).docId, true);
  if ("error" in ctx) return ctx.error;
  const body = await req.json().catch(() => null);
  const find = typeof body?.find === "string" ? body.find : "";
  const next = typeof body?.next === "string" ? body.next.trim() : "";
  if (!find || !next || next.length > 600) return jsonError(400, "고친 문장을 써 주세요.");
  if (next.includes(BLANK)) return jsonError(400, `${BLANK} 자리를 채워 주세요.`);
  if (next === find) return jsonError(400, "바뀐 곳이 없어요.");
  const id = ctx.doc.id;
  // 칸 맡기: 남이 맡은 칸의 문장이면 force 일 때만
  if (body?.force !== true) {
    const text = docText(id);
    const at = text.indexOf(find);
    const cell = at >= 0 ? cellAt(cellsOf(text), at) : null;
    const owner = cell && claimsOf(id).find((c) => c.cell === cell.key);
    if (owner && owner.id !== ctx.user.id)
      return NextResponse.json(
        { error: `「${cell.key}」 칸은 ${owner.name} 님이 맡은 칸이에요. 그래도 고칠까요?`, claimed: { cell: cell.key, name: owner.name } },
        { status: 409 },
      );
  }
  const recent = get<{ n: number }>(
    "SELECT COUNT(*) n FROM doc_versions WHERE doc_id = ? AND label = '문장 다듬기 전' AND created_at > datetime('now', '-10 minutes')",
    id,
  );
  if (!recent?.n) saveVersion(id, ctx.user.id, "문장 다듬기 전");
  const r = applyReplace(id, ctx.user.id, false, find, next);
  if (typeof r === "string") return jsonError(409, r);
  publish(ctx.doc.team_id, { type: "doc", docId: id, update: toB64(r) });
  return NextResponse.json(now(id));
}

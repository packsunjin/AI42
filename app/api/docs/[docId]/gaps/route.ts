import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { docContext, jsonError } from "@/lib/api";
import { docText } from "@/lib/docs";
import { saveAnswer } from "@/lib/aiLog";
import { askClaude } from "@/lib/claude";
import { gapPrompt, type GapRequest, type WeaveItem } from "@/lib/gapAi";
import { serverAiEnabled, takeAiQuota } from "@/lib/plan";

export const maxDuration = 120;

type Params = { params: Promise<{ docId: string }> };

/** 질문에 답해서 글을 채운 것을 남긴다: { question, text, ai } */
export async function PUT(req: Request, { params }: Params) {
  const ctx = await docContext((await params).docId, true);
  if ("error" in ctx) return ctx.error;
  const d = await req.json().catch(() => null);
  const text = String(d?.text ?? "").trim();
  if (!text) return jsonError(400, "넣은 문장이 없어요.");
  saveAnswer(ctx.doc.id, ctx.user.id, String(d?.question ?? ""), text, d?.ai === true ? 1 : d?.ai === "local" ? 2 : 0);
  return NextResponse.json({ ok: true });
}

/** 모둠 패스: 운영자 키로 더 묻거나 답을 문장에 잇는다. body 는 lib/gapAi.ts 의 GapRequest */
export async function POST(req: Request, { params }: Params) {
  const ctx = await docContext((await params).docId, true);
  if ("error" in ctx) return ctx.error;
  if (!serverAiEnabled()) return jsonError(503, "지금은 키 없이 쓰는 AI를 쓸 수 없어요.");
  const d = await req.json().catch(() => null);
  const s = (v: unknown, n: number) => String(v ?? "").slice(0, n);
  const r: GapRequest =
    d?.mode === "weave"
      ? {
          mode: "weave",
          items: (Array.isArray(d.items) ? d.items : []).slice(0, 30).map((x: Partial<WeaveItem>) => ({
            quote: s(x?.quote, 1000), place: s(x?.place, 200), ask: s(x?.ask, 300), answer: s(x?.answer, 500),
          })),
        }
      : { mode: "ask", asked: (Array.isArray(d?.asked) ? d.asked : []).slice(0, 40).map((x: unknown) => s(x, 300)) };
  if (r.mode === "weave" && !r.items.length) return jsonError(400, "이을 답이 없어요.");
  const quota = takeAiQuota(ctx.doc.team_id);
  if (quota) return jsonError(402, quota);
  try {
    const p = gapPrompt(ctx.doc.kind, ctx.doc.title, docText(ctx.doc.id), r);
    return NextResponse.json(await askClaude(new Anthropic(), p.schema, p.system, p.content));
  } catch (err) {
    console.error("gap ai", err);
    return jsonError(502, "Claude에 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요.");
  }
}

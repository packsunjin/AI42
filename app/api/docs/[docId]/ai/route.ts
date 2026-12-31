import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { docContext, jsonError } from "@/lib/api";
import { docText } from "@/lib/docs";
import { addSuggestion } from "@/lib/collab";
import { limitsFor, PASS_REQUIRED, serverAiEnabled, takeAiQuota } from "@/lib/plan";
import { MODEL, Output, systemFor, userMessage } from "@/lib/aiPrompt";

export const maxDuration = 120;

/** 모둠 패스: 운영자 키로 Claude를 부르고 제안을 올린다. 모둠마다 하루 횟수 제한. */
export async function POST(req: Request, { params }: { params: Promise<{ docId: string }> }) {
  const ctx = await docContext((await params).docId, true);
  if ("error" in ctx) return ctx.error;
  if (!serverAiEnabled()) return jsonError(503, "지금은 키 없이 쓰는 AI를 쓸 수 없어요.");
  if (!limitsFor(ctx.doc.team_id).aiPerDay) return jsonError(402, PASS_REQUIRED);

  const { request } = (await req.json().catch(() => ({}))) as { request?: string };
  const ask = String(request ?? "").trim().slice(0, 2000);
  if (!ask) return jsonError(400, "부탁할 내용을 써 주세요.");

  const quota = takeAiQuota(ctx.doc.team_id); // 패스를 쓴 것으로도 표시한다 (환불 계산)
  if (quota) return jsonError(402, quota);

  try {
    const client = new Anthropic(); // ANTHROPIC_API_KEY (테스트에서는 ANTHROPIC_BASE_URL 도)
    const res = await client.beta.messages.parse({
      model: MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium", format: betaZodOutputFormat(Output) },
      system: systemFor(ctx.doc.kind),
      messages: [{ role: "user", content: userMessage(ctx.doc.title, docText(ctx.doc.id), ask) }],
    });
    if (res.stop_reason === "refusal") return NextResponse.json({ message: "AI가 이 요청을 거절했어요." });
    const out = res.parsed_output;
    if (!out) return jsonError(502, "AI 답을 읽지 못했어요. 다시 시도해 주세요.");
    if (out.suggestions.length === 0) return NextResponse.json({ message: "AI가 고칠 곳을 찾지 못했어요." });
    let ok = 0;
    const failed: string[] = [];
    for (const s of out.suggestions) {
      const r = addSuggestion(ctx.doc, ctx.user.id, s.find, s.replace, s.reason, { request: ask, via: "글자리 AI (Claude)" });
      if (typeof r === "string") failed.push(r);
      else ok++;
    }
    return NextResponse.json({
      message: `제안 ${ok}개를 올렸어요.` + (failed.length ? ` (${failed.length}개는 못 올림: ${failed.join(" / ")})` : ""),
    });
  } catch (err) {
    console.error("server ai", err);
    return jsonError(502, "Claude에 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요.");
  }
}

import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { DEMO_READ_ONLY, jsonError } from "@/lib/api";
import { currentUser } from "@/lib/auth";
import { docText, getDoc, listDocs } from "@/lib/docs";
import { getTeamFor } from "@/lib/teams";
import { serverAiEnabled, takeAiQuota } from "@/lib/plan";
import { MODEL } from "@/lib/aiPrompt";
import { Analysis, ANALYSIS_SYSTEM, analysisMessage } from "@/lib/galaxyAi";

export const maxDuration = 120;

/** 모둠 패스: 운영자 키로 키워드 우주를 분석한다. body: { docId } 또는 { teamId } */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return jsonError(401, "로그인이 풀렸어요. 다시 로그인해 주세요.");
  if (user.demo) return jsonError(403, DEMO_READ_ONLY);
  if (!serverAiEnabled()) return jsonError(503, "지금은 키 없이 쓰는 AI를 쓸 수 없어요.");
  const body = (await req.json().catch(() => ({}))) as { docId?: number; teamId?: number };

  let teamId: number;
  let title: string;
  let text: string;
  if (body.docId) {
    const doc = getDoc(Number(body.docId));
    if (!doc || !getTeamFor(doc.team_id, user.id)) return jsonError(404, "보고서를 찾을 수 없어요.");
    teamId = doc.team_id;
    title = doc.title;
    text = docText(doc.id);
  } else {
    const team = getTeamFor(Number(body.teamId), user.id);
    if (!team) return jsonError(404, "모둠을 찾을 수 없어요.");
    teamId = team.id;
    title = team.name;
    text = listDocs(team.id)
      .map((d) => `# ${d.title}\n${docText(d.id)}`)
      .join("\n\n");
  }
  const quota = takeAiQuota(teamId);
  if (quota) return jsonError(402, quota);

  try {
    const res = await new Anthropic().beta.messages.parse({
      model: MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium", format: betaZodOutputFormat(Analysis) },
      system: ANALYSIS_SYSTEM,
      messages: [{ role: "user", content: analysisMessage(title, text, user.career) }],
    });
    if (res.stop_reason === "refusal") return jsonError(422, "AI가 이 글의 분석을 거절했어요.");
    if (!res.parsed_output) return jsonError(502, "AI 답을 읽지 못했어요. 다시 시도해 주세요.");
    return NextResponse.json(res.parsed_output);
  } catch (err) {
    console.error("galaxy ai", err);
    return jsonError(502, "Claude에 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요.");
  }
}

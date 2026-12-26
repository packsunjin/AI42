import Anthropic from "@anthropic-ai/sdk";
import { Output, systemFor, userMessage } from "./aiPrompt";
import { askClaude } from "./claude";
import { ANALYSIS_SYSTEM, Analysis, analysisMessage } from "./galaxyAi";
import { gapPrompt, type GapRequest } from "./gapAi";

/*
 * 내 Claude API 키로 부르기. 서버를 거치지 않고 이 브라우저에서 바로 부른다.
 * 딸린 코드가 커서(550KB) 키를 쓰는 사람만 그때 받는다: const { askEdits } = await import("@/lib/myClaude")
 */
const claude = (apiKey: string) => new Anthropic({ apiKey, dangerouslyAllowBrowser: true });

/** AI에게 부탁하기: 수정 제안 */
export const askEdits = (key: string, kind: string, title: string, text: string, request: string) =>
  askClaude(claude(key), Output, systemFor(kind), userMessage(title, text, request));

/** 빈 곳 찾기: 더 묻기, 답을 문장에 잇기 */
export const askGaps = (key: string, kind: string, title: string, text: string, r: GapRequest) => {
  const p = gapPrompt(kind, title, text, r);
  return askClaude(claude(key), p.schema, p.system, p.content);
};

/** 키워드 우주: 개념 묶기 */
export const askGalaxy = (key: string, title: string, text: string, career: string) =>
  askClaude(claude(key), Analysis, ANALYSIS_SYSTEM, analysisMessage(title, text, career));

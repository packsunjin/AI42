import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";
import { MODEL } from "./aiPrompt";

/** Claude 를 불러 정해진 모양의 답을 받는다. 안 되면 학생이 읽을 수 있는 말로 Error 를 던진다. */
export async function askClaude<T extends z.ZodType>(client: Anthropic, schema: T, system: string, content: string): Promise<z.infer<T>> {
  let res;
  try {
    res = await client.beta.messages.parse({
      model: MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium", format: betaZodOutputFormat(schema) },
      system,
      messages: [{ role: "user", content }],
    });
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) throw new Error("API 키가 틀렸어요. 'AI에게 부탁하기'에서 키를 다시 넣어 주세요.");
    if (err instanceof Anthropic.RateLimitError) throw new Error("요청이 너무 많아요. 잠시 뒤에 다시 해 주세요.");
    if (err instanceof Anthropic.APIConnectionError) throw new Error("Claude에 연결하지 못했어요. 인터넷을 확인해 주세요.");
    if (err instanceof Anthropic.APIError) throw new Error(`Claude 오류 (${err.status}). 잠시 뒤에 다시 해 주세요.`);
    throw new Error("AI 답을 읽지 못했어요. 다시 시도해 주세요."); // 답이 정해진 모양이 아닐 때
  }
  if (res.stop_reason === "refusal") throw new Error("AI가 이 요청을 거절했어요.");
  if (res.stop_reason === "max_tokens") throw new Error("답이 너무 길어서 잘렸어요. 조금씩 나눠서 해 주세요.");
  if (!res.parsed_output) throw new Error("AI 답을 읽지 못했어요. 다시 시도해 주세요.");
  return res.parsed_output as z.infer<T>;
}

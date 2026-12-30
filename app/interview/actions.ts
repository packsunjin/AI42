"use server";

import { requireUser } from "@/lib/auth";
import { saveAnswer } from "@/lib/interview";

/** 면접 질문 하나의 답과 표시 저장 */
export async function saveInterview(x: { qid: string; question: string; answer: string; mark: "" | "ok" | "again"; seconds: number }): Promise<boolean> {
  const user = await requireUser("/interview");
  return saveAnswer(user.id, x);
}

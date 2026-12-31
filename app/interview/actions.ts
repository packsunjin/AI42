"use server";

import { requireUser } from "@/lib/auth";
import { saveAnswer } from "@/lib/interview";

/** 면접 질문 하나의 답과 표시 저장 */
export async function saveInterview(x: { qid: string; question: string; answer: string; mark: "" | "ok" | "again"; seconds: number }): Promise<boolean> {
  const user = await requireUser("/interview");
  return saveAnswer(user.id, x);
}

/** 꼬리 질문 답 저장. 서버가 내 보고서의 말과 다시 견준다 */
export async function saveTail(x: { sid: string; step: string; answer: string; seconds: number; voice: boolean }) {
  const user = await requireUser("/interview?mode=tail");
  const { saveDrillAnswer } = await import("@/lib/drillStore");
  return saveDrillAnswer(user.id, user.career, x);
}

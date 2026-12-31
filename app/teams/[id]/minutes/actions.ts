"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { roleIn } from "@/lib/teams";
import { draftMinutes, rangeOf, saveAsMeeting, type Draft, type Kind } from "@/lib/minutes";

/* 채팅으로 회의록 (lib/minutes.ts). 저장하면 보통 회의록 한 장 (app/teams/[id]/meetings). 선생님은 못 만든다 */
async function writer(teamId: number) {
  const user = await requireUser();
  const role = roleIn(teamId, user.id);
  return role && role !== "teacher" ? user : null;
}

export async function makeDraft(teamId: number, kind: Kind, a = "", b = ""): Promise<Draft | { error: string }> {
  if (!(await writer(teamId))) return { error: "모둠원만 만들 수 있어요." };
  const r = rangeOf(teamId, kind, a, b);
  if (!r) return { error: kind === "pick" ? "날짜를 골라 주세요." : "아직 채팅이 없어요." };
  return draftMinutes(teamId, r);
}

export async function storeMinutes(teamId: number, day: string, body: string, from = "", to = ""): Promise<{ id: number } | { error: string }> {
  const user = await writer(teamId);
  if (!user) return { error: "모둠원만 저장할 수 있어요." };
  const r = saveAsMeeting(teamId, user.id, day, body, from, to);
  if (typeof r === "string") return { error: r };
  revalidatePath(`/teams/${teamId}`, "layout");
  return { id: r };
}

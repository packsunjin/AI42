"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { roleIn } from "@/lib/teams";
import { draftMinutes, rangeOf, removeMinutes, saveMinutes, type Draft, type Kind } from "@/lib/minutes";

/* 채팅으로 회의록 (lib/minutes.ts). 선생님은 읽기만 */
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

export async function storeMinutes(teamId: number, id: number | null, day: string, body: string, from = "", to = ""): Promise<{ id: number } | { error: string }> {
  const user = await writer(teamId);
  if (!user) return { error: "모둠원만 저장할 수 있어요." };
  const r = saveMinutes(teamId, user.id, id, day, body, from, to);
  if (typeof r === "string") return { error: r };
  revalidatePath(`/teams/${teamId}/minutes`);
  return { id: r };
}

export async function dropMinutes(teamId: number, id: number) {
  if (!(await writer(teamId))) return;
  removeMinutes(teamId, id);
  revalidatePath(`/teams/${teamId}/minutes`);
  redirect(`/teams/${teamId}/minutes`);
}

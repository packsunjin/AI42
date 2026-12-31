"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { roleIn } from "@/lib/teams";
import { createMeeting, getMeeting, makeTasks, meetingTasks, removeMeeting, saveField } from "@/lib/meeting";

/* 모둠 회의록 (lib/meeting.ts). 선생님은 읽기만 */
async function writer(teamId: number) {
  const user = await requireUser();
  const role = roleIn(teamId, user.id);
  return role && role !== "teacher" ? user : null;
}

export async function newMeeting(teamId: number) {
  const user = await writer(teamId);
  if (!user) return;
  const id = createMeeting(teamId, user.id);
  revalidatePath(`/teams/${teamId}/meetings`);
  redirect(`/teams/${teamId}/meetings/${id}`);
}

export async function saveMeetingField(teamId: number, id: number, field: string, value: string): Promise<string | null> {
  const user = await writer(teamId);
  if (!user) return "모둠원만 고칠 수 있어요.";
  return saveField(teamId, id, user, field, value);
}

/** 다른 모둠원이 고친 회의록을 다시 받는다 */
export async function loadMeeting(teamId: number, id: number) {
  const user = await requireUser();
  if (!roleIn(teamId, user.id)) return null;
  const m = getMeeting(teamId, id);
  return m ? { meeting: m, tasks: meetingTasks(id) } : null;
}

export async function meetingToTasks(teamId: number, id: number): Promise<{ n: number } | { error: string }> {
  const user = await writer(teamId);
  if (!user) return { error: "모둠원만 할 일을 만들 수 있어요." };
  const n = makeTasks(teamId, id, user.id);
  if (typeof n === "string") return { error: n };
  revalidatePath(`/teams/${teamId}`, "layout");
  return { n };
}

export async function deleteMeeting(teamId: number, id: number) {
  const user = await writer(teamId);
  if (!user) return;
  removeMeeting(teamId, id);
  revalidatePath(`/teams/${teamId}/meetings`);
  redirect(`/teams/${teamId}/meetings`);
}

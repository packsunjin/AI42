"use server";

import { requireUser } from "@/lib/auth";
import { deleteActivity, listActivities, saveActivity } from "@/lib/activity";
import type { Activity } from "@/lib/activityText";

/** 활동 하나 저장. 바뀐 목록을 돌려준다 (안 되면 null) */
export async function saveAct(x: Record<string, unknown>): Promise<Activity[] | null> {
  const user = await requireUser("/record/activity");
  return saveActivity(user.id, x) ? listActivities(user.id) : null;
}

export async function deleteAct(id: number): Promise<Activity[] | null> {
  const user = await requireUser("/record/activity");
  return deleteActivity(user.id, Number(id)) ? listActivities(user.id) : null;
}

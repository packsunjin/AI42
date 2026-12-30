"use server";

import { requireUser } from "@/lib/auth";
import { addExam, dropExam, listExams } from "@/lib/calendar";
import type { Exam } from "@/lib/calendarDays";

/** 시험 기간 넣기. 바뀐 목록이나 안 된 까닭 */
export async function saveExam(name: string, start: string, end: string): Promise<{ exams: Exam[] } | { error: string }> {
  const user = await requireUser("/calendar");
  const err = addExam(user.id, String(name ?? ""), String(start ?? ""), String(end ?? ""));
  return err ? { error: err } : { exams: listExams(user.id) };
}

export async function deleteExam(id: number): Promise<Exam[]> {
  const user = await requireUser("/calendar");
  dropExam(user.id, Number(id));
  return listExams(user.id);
}

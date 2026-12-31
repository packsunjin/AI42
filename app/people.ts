"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createSession, destroySession, requireUser, verifyPassword } from "@/lib/auth";
import { saveNow } from "@/lib/cloud";
import { db, get, logActivity } from "@/lib/db";
import { renameSpeaker } from "@/lib/deckStore";
import { clientIp, onward, SLOW_DOWN } from "@/lib/enter";
import { publish } from "@/lib/events";
import { fail, str, type FormState } from "@/lib/form";
import { eraseAccount, leaveTeam, makeOwner, renewCodes } from "@/lib/leave";
import { tooMany } from "@/lib/limit";
import { notify } from "@/lib/notify";
import { newNumber, takeNumber } from "@/lib/numberLogin";
import { roleIn } from "@/lib/teams";

/* ---------- 내 계정 ---------- */

/** 다른 컴퓨터에서 넣을 숫자 (lib/numberLogin.ts) */
export async function getNumber() {
  return newNumber((await requireUser()).id);
}

export async function loginByNumber(next: string, _: FormState, form: FormData): Promise<FormState> {
  const code = str(form, "code").replace(/\D/g, "");
  if (code.length !== 8) return fail(form, "숫자 여덟 자리를 넣어 주세요.", ["code"]);
  if (tooMany(`number:${await clientIp()}`, 200, 10)) return { error: SLOW_DOWN }; // 컴퓨터실에서는 한 반이 한꺼번에 들어온다
  const id = takeNumber(code);
  if (!id) return { error: "숫자가 다르거나 3분이 지났어요. 휴대폰에서 숫자를 새로 받아 주세요." };
  await createSession(id, form.has("shared"));
  notify([id], null, "login", "휴대폰 숫자로 다른 컴퓨터에서 로그인했어요. 내가 아니면 비밀번호를 바꾸세요. 모든 기기에서 로그아웃돼요.", "/me");
  redirect(onward(id, next));
}

export async function rename(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const name = str(form, "name");
  if (!name || name.length > 30) return fail(form, "이름을 1~30자로 입력해 주세요.", ["name"]);
  db.prepare("UPDATE users SET name = ? WHERE id = ?").run(name, user.id);
  renameSpeaker(user.id, user.name, name);
  revalidatePath("/", "layout");
  return { message: "이름을 바꿨어요. 이미 적어 둔 완성본 표지의 이름은 그대로예요." };
}

export async function removeMe(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  if (tooMany(`login:${await clientIp()}:${user.email}`, 10, 10)) return { error: SLOW_DOWN };
  const { password_hash } = get<{ password_hash: string }>("SELECT password_hash FROM users WHERE id = ?", user.id)!;
  if (!verifyPassword(String(form.get("password") ?? ""), password_hash)) return { error: "비밀번호가 틀렸어요." };
  eraseAccount(user.id);
  await destroySession();
  await saveNow();
  redirect("/login?out=bye");
}

/* ---------- 모둠 관리 ---------- */

const asOwner = async (teamId: number) => {
  const user = await requireUser();
  return roleIn(teamId, user.id) === "owner" ? user : null;
};
const refresh = (teamId: number) => {
  publish(teamId, { type: "members" });
  revalidatePath("/teams", "layout");
};

export async function renameTeam(teamId: number, _: FormState, form: FormData): Promise<FormState> {
  const user = await asOwner(teamId);
  if (!user) return { error: "모둠장만 바꿀 수 있어요." };
  const name = str(form, "name");
  const description = str(form, "description");
  if (!name || name.length > 50) return fail(form, "모둠 이름을 1~50자로 입력해 주세요.", ["name", "description"]);
  if (description.length > 200) return fail(form, "탐구 주제는 200자 이내로 써 주세요.", ["name", "description"]);
  db.prepare("UPDATE teams SET name = ?, description = ? WHERE id = ?").run(name, description, teamId);
  refresh(teamId);
  return { message: "바꿨어요." };
}

export async function renewInvite(teamId: number) {
  if (!(await asOwner(teamId))) return;
  renewCodes(teamId);
  refresh(teamId);
}

export async function handOver(teamId: number, userId: number) {
  const user = await asOwner(teamId);
  if (!user || roleIn(teamId, userId) !== "member") return;
  makeOwner(teamId, userId);
  logActivity(teamId, user.id, "team.owner", String(userId));
  refresh(teamId);
}

export async function kick(teamId: number, userId: number) {
  const user = await asOwner(teamId);
  if (!user || userId === user.id) return;
  leaveTeam(teamId, userId, user.id);
  refresh(teamId);
}

export async function leave(teamId: number) {
  const user = await requireUser();
  leaveTeam(teamId, user.id);
  await saveNow();
  revalidatePath("/teams", "layout");
  redirect("/teams");
}

"use server";

import { redirect } from "next/navigation";
import { hasPass, limitsFor, LIMITS, usePass } from "@/lib/plan";
import { kindOf } from "@/lib/templates";
import { getDoc, initDoc, removeDoc, restoreVersion, saveVersion } from "@/lib/docs";
import { toB64 } from "@/lib/b64";
import { headers } from "next/headers";
import { createToken, deleteToken } from "@/lib/tokens";
import { revalidatePath } from "next/cache";
import { db, logActivity } from "@/lib/db";
import { createSession, destroySession, hashPassword, requireUser, safeNext, verifyPassword } from "@/lib/auth";
import { newInviteCode, roleIn, TEACHER_READ_ONLY } from "@/lib/teams";
import { publish } from "@/lib/events";
import { saveNow } from "@/lib/cloud";
import { getOrder, refund } from "@/lib/orders";
import { ipOf, tooMany } from "@/lib/limit";
import { randomBytes } from "node:crypto";
import { classFor, createClass, linkTeam, toggleSession } from "@/lib/classes";
import { importText } from "@/lib/importDoc";
import { markRead, onDeed, onJoin, onTaskAssigned, today } from "@/lib/notify";

export type FormState = { error?: string; message?: string; values?: Record<string, string> } | undefined;

/** Echo non-secret fields back so the form keeps what the user typed after an error. */
const fail = (form: FormData, error: string, keys: string[]): FormState => ({
  error,
  values: Object.fromEntries(keys.map((k) => [k, String(form.get(k) ?? "")])),
});

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const isDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !!Date.parse(s);

type Account = { id: number; password_hash: string };
const SLOW_DOWN = "너무 여러 번 틀렸어요. 10분 뒤에 다시 해 주세요.";
const clientIp = async () => ipOf(await headers());

export async function signup(_: FormState, form: FormData): Promise<FormState> {
  const name = str(form, "name");
  const email = str(form, "email").toLowerCase();
  const password = String(form.get("password") ?? "");
  const err = (msg: string) => fail(form, msg, ["name", "email"]);
  if (!name || name.length > 30) return err("이름을 1~30자로 입력해 주세요.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return err("이메일 형식이 올바르지 않아요.");
  if (password.length < 8) return err("비밀번호는 8자 이상이어야 해요.");
  if (tooMany(`signup:${await clientIp()}`, 30, 60)) return err("가입을 너무 많이 시도했어요. 한 시간 뒤에 다시 해 주세요.");
  const old = db.prepare("SELECT id, password_hash FROM users WHERE email = ?").get(email) as Account | undefined;
  if (old) {
    // 이미 가입한 걸 잊고 다시 가입하는 사람: 비밀번호가 맞으면 그냥 들여보낸다
    if (tooMany(`login:${await clientIp()}:${email}`, 10, 10)) return err(SLOW_DOWN);
    if (!verifyPassword(password, old.password_hash)) return err("이미 가입한 이메일이에요. 아래 '로그인'을 눌러 들어가 주세요.");
    await createSession(old.id);
  } else {
    const { lastInsertRowid } = db
      .prepare("INSERT INTO users (email, name, password_hash) VALUES (?, ?, ?)")
      .run(email, name, hashPassword(password));
    await createSession(Number(lastInsertRowid));
    await saveNow();
  }
  redirect("/teams");
}

export async function login(next: string, _: FormState, form: FormData): Promise<FormState> {
  const email = str(form, "email").toLowerCase();
  const password = String(form.get("password") ?? "");
  if (tooMany(`login:${await clientIp()}:${email}`, 10, 10)) return fail(form, SLOW_DOWN, ["email"]);
  const user = db.prepare("SELECT id, password_hash FROM users WHERE email = ?").get(email) as Account | undefined;
  if (!user) return fail(form, "이 이메일로 가입한 계정이 없어요. 오타가 없는지 보고, 처음이면 아래 '회원가입'을 눌러 주세요.", ["email"]);
  if (!verifyPassword(password, user.password_hash)) return fail(form, "비밀번호가 틀렸어요. 한글로 입력되거나 Caps Lock이 켜져 있지 않은지 확인해 주세요.", ["email"]);
  await createSession(user.id);
  redirect(safeNext(next));
}

export async function changePassword(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const next = String(form.get("next") ?? "");
  if (tooMany(`login:${await clientIp()}:${user.email}`, 10, 10)) return { error: SLOW_DOWN };
  const row = db.prepare("SELECT id, password_hash FROM users WHERE id = ?").get(user.id) as Account;
  if (!verifyPassword(String(form.get("password") ?? ""), row.password_hash)) return { error: "지금 비밀번호가 틀렸어요." };
  if (next.length < 8) return { error: "새 비밀번호는 8자 이상이어야 해요." };
  db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(hashPassword(next), user.id);
  db.prepare("DELETE FROM sessions WHERE user_id = ?").run(user.id); // 다른 기기는 모두 로그아웃
  await createSession(user.id);
  await saveNow();
  return { message: "비밀번호를 바꿨어요. 다른 기기에서는 로그아웃됐어요." };
}

export async function logout() {
  await destroySession();
  redirect("/login?out=1");
}

export async function createTeam(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const name = str(form, "name");
  const description = str(form, "description");
  const err = (msg: string) => fail(form, msg, ["name", "description"]);
  if (!name || name.length > 50) return err("팀 이름을 1~50자로 입력해 주세요.");
  if (description.length > 200) return err("설명은 200자 이내로 써 주세요.");

  const { lastInsertRowid } = db
    .prepare("INSERT INTO teams (name, description, invite_code, owner_id) VALUES (?, ?, ?, ?)")
    .run(name, description, newInviteCode(), user.id);
  const teamId = Number(lastInsertRowid);
  db.prepare("INSERT INTO team_members (team_id, user_id, role) VALUES (?, ?, 'owner')").run(
    teamId,
    user.id,
  );
  logActivity(teamId, user.id, "team.create", name);
  await saveNow();
  redirect(`/teams/${teamId}`);
}

export async function joinTeam(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const code = str(form, "code").toUpperCase();
  // 학생 초대 코드면 팀원, 선생님 초대 코드면 읽기 전용 선생님으로 들어간다
  const team = db.prepare("SELECT id, invite_code FROM teams WHERE invite_code = ? OR teacher_code = ?").get(code, code) as
    | { id: number; invite_code: string }
    | undefined;
  if (!team) return fail(form, "초대 코드를 찾을 수 없어요.", ["code"]);
  const role = team.invite_code === code ? "member" : "teacher";
  if (role === "teacher" && !hasPass(team.id))
    return fail(form, "이 모둠의 모둠 패스가 끝나서 선생님 코드를 쓸 수 없어요. 팀장에게 알려 주세요.", ["code"]);

  const res = db
    .prepare("INSERT OR IGNORE INTO team_members (team_id, user_id, role) VALUES (?, ?, ?)")
    .run(team.id, user.id, role);
  if (res.changes > 0) {
    logActivity(team.id, user.id, "team.join");
    if (role === "teacher") usePass(team.id);
    onJoin(team.id, user.id, role);
    publish(team.id, { type: "members" });
  }
  revalidatePath("/teams");
  redirect(`/teams/${team.id}`);
}

/** 팀 페이지에서 createDoc.bind(null, teamId) 로 쓴다. */
export async function createDoc(teamId: number, _: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const role = roleIn(teamId, user.id);
  if (!role) return { error: "팀을 찾을 수 없어요." };
  if (role === "teacher") return { error: TEACHER_READ_ONLY };
  const title = str(form, "title");
  if (!title || title.length > 100) return fail(form, "문서 제목을 1~100자로 입력해 주세요.", ["title"]);
  const { n } = db.prepare("SELECT COUNT(*) AS n FROM docs WHERE team_id = ? AND deleted_at IS NULL").get(teamId) as { n: number };
  if (n >= limitsFor(teamId).docs)
    return fail(
      form,
      `무료 모둠은 문서를 ${LIMITS.free.docs}개까지 만들 수 있어요. 모둠 패스를 사면 제한 없이 만들 수 있어요.`,
      ["title"],
    );
  if (n >= LIMITS.free.docs) usePass(teamId);
  const due = str(form, "day");
  if (due && !isDay(due)) return fail(form, "내는 날을 다시 골라 주세요.", ["title", "kind"]);

  const kind = kindOf(str(form, "kind"));
  // 구글 문서 등에서 받은 파일을 가져오면 그 글로 시작한다 (아무의 기여로도 세지 않음)
  const file = form.get("file");
  let body = kind.body;
  if (file instanceof File && file.size > 0) {
    const r = await importText(file);
    if ("error" in r) return fail(form, r.error, ["title", "kind"]);
    body = r.text;
  }
  const { lastInsertRowid } = db
    .prepare("INSERT INTO docs (team_id, title, creator_id, kind, due) VALUES (?, ?, ?, ?, ?)")
    .run(teamId, title, user.id, kind.id, due || null);
  initDoc(Number(lastInsertRowid), body);
  logActivity(teamId, user.id, "doc.create", title);
  publish(teamId, { type: "docs" });
  redirect(`/docs/${lastInsertRowid}`);
}

/** 내 AI 연결용 토큰 만들기. 토큰은 이때 한 번만 보여준다. */
export async function newToken(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const name = str(form, "name") || "내 AI";
  if (name.length > 50) return fail(form, "이름은 50자 이내로 써 주세요.", ["name"]);
  const token = createToken(user.id, name);
  const h = await headers();
  const url = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}/api/mcp`;
  revalidatePath("/settings");
  return {
    message:
      `토큰: ${token}\n(이 화면을 벗어나면 다시 볼 수 없어요. 다른 사람에게 보여주지 마세요.)\n\n` +
      `Claude Code에 연결하는 명령:\n` +
      `claude mcp add --transport http ai42 ${url} --header "Authorization: Bearer ${token}"`,
  };
}

export async function removeToken(form: FormData) {
  const user = await requireUser();
  deleteToken(user.id, Number(form.get("id")));
  revalidatePath("/settings");
}

/** 내 진로 저장 (키워드 우주의 진로 별) */
export async function setCareer(career: string) {
  const user = await requireUser();
  const v = career.trim().slice(0, 40);
  db.prepare("UPDATE users SET career = ? WHERE id = ?").run(v, user.id);
  return v;
}

/* ---------- 수업 모드 ---------- */

export async function newClass(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const name = str(form, "name");
  if (!name || name.length > 50) return fail(form, "수업 이름을 1~50자로 입력해 주세요.", ["name"]);
  const id = createClass(user.id, name);
  redirect(`/classes/${id}`);
}

export async function toggleClass(classId: number) {
  const user = await requireUser();
  if (!classFor(classId, user.id)) return;
  toggleSession(classId);
  revalidatePath(`/classes/${classId}`);
}

/** 팀장만 모둠을 수업에 연결할 수 있다 */
export async function linkClass(teamId: number, _: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  if (roleIn(teamId, user.id) !== "owner") return { error: "팀장만 수업에 연결할 수 있어요." };
  const err = linkTeam(teamId, user.id, str(form, "code"));
  if (err) return fail(form, err, ["code"]);
  revalidatePath(`/teams/${teamId}`);
  return { message: "수업에 연결했어요. 선생님이 모둠을 볼 수 있어요." };
}

/* ---------- 공유 링크 (키워드 우주, 별자리만) ---------- */

export async function shareGalaxy(target: { docId?: number; teamId?: number }, on: boolean): Promise<string | null> {
  const user = await requireUser();
  const table = target.docId ? "docs" : "teams";
  const id = target.docId ?? target.teamId!;
  const teamId = target.docId
    ? (db.prepare("SELECT team_id FROM docs WHERE id = ? AND deleted_at IS NULL").get(id) as { team_id: number } | undefined)?.team_id
    : id;
  const role = teamId ? roleIn(teamId, user.id) : null;
  if (!role || role === "teacher") return null;
  const cur = (db.prepare(`SELECT share_token FROM ${table} WHERE id = ?`).get(id) as { share_token: string | null }).share_token;
  if (on && cur) return cur;
  const token = on ? randomBytes(12).toString("base64url") : null;
  db.prepare(`UPDATE ${table} SET share_token = ? WHERE id = ?`).run(token, id);
  return token;
}

/* ---------- 문서 관리: 이름 바꾸기, 지우기, 버전 ---------- */

/** 쓸 수 있는 사람(선생님 아님)만. 지우기는 만든 사람이나 팀장만. */
async function docFor(docId: number, owner = false) {
  const user = await requireUser();
  const doc = getDoc(docId);
  const role = doc ? roleIn(doc.team_id, user.id) : null;
  if (!doc || !role || role === "teacher") return null;
  if (owner && role !== "owner" && doc.creator_id !== user.id) return null;
  return { user, doc };
}

export async function renameDoc(docId: number, _: FormState, form: FormData): Promise<FormState> {
  const c = await docFor(docId);
  if (!c) return { error: "이 문서를 고칠 수 없어요." };
  const title = str(form, "title");
  if (!title || title.length > 100) return fail(form, "문서 제목을 1~100자로 입력해 주세요.", ["title"]);
  db.prepare("UPDATE docs SET title = ? WHERE id = ?").run(title, docId);
  logActivity(c.doc.team_id, c.user.id, "doc.rename", title);
  publish(c.doc.team_id, { type: "docs" });
  revalidatePath(`/docs/${docId}`);
  return { message: "이름을 바꿨어요." };
}

/** 내는 날. 비우면 없앤다 */
export async function setDue(docId: number, _: FormState, form: FormData): Promise<FormState> {
  const c = await docFor(docId);
  if (!c) return { error: "이 문서를 고칠 수 없어요." };
  const due = str(form, "day");
  if (due && !isDay(due)) return { error: "내는 날을 다시 골라 주세요." };
  db.prepare("UPDATE docs SET due = ? WHERE id = ?").run(due || null, docId);
  publish(c.doc.team_id, { type: "docs" });
  revalidatePath("/teams", "layout");
  revalidatePath(`/docs/${docId}`);
  return { message: due ? "내는 날을 정했어요." : "내는 날을 지웠어요." };
}

export async function deleteDoc(docId: number) {
  const c = await docFor(docId, true);
  if (!c) return;
  removeDoc(docId);
  logActivity(c.doc.team_id, c.user.id, "doc.delete", c.doc.title);
  publish(c.doc.team_id, { type: "docs" });
  redirect(`/teams/${c.doc.team_id}`);
}

export async function saveVersionNow(docId: number, _: FormState, form: FormData): Promise<FormState> {
  const c = await docFor(docId);
  if (!c) return { error: "이 문서를 고칠 수 없어요." };
  saveVersion(docId, c.user.id, str(form, "label") || "직접 저장");
  revalidatePath(`/docs/${docId}/history`);
  return { message: "지금 글을 저장했어요." };
}

export async function restoreDoc(docId: number, versionId: number) {
  const c = await docFor(docId);
  if (!c) return;
  const update = restoreVersion(docId, c.user.id, versionId);
  if (!update) return;
  publish(c.doc.team_id, { type: "doc", docId, update: toB64(update) });
  logActivity(c.doc.team_id, c.user.id, "doc.restore", c.doc.title);
  redirect(`/docs/${docId}`);
}

/* ---------- 할 일 (역할 분담, 마감) ---------- */

async function teamWriter(teamId: number) {
  const user = await requireUser();
  const role = roleIn(teamId, user.id);
  return role && role !== "teacher" ? user : null;
}

export async function addTask(teamId: number, _: FormState, form: FormData): Promise<FormState> {
  const user = await teamWriter(teamId);
  if (!user) return { error: "할 일을 만들 수 없어요." };
  const title = str(form, "title");
  const due = str(form, "due");
  const who = Number(str(form, "assignee")) || null;
  const keep = (m: string) => fail(form, m, ["title", "due", "assignee"]);
  if (!title || title.length > 100) return keep("할 일을 1~100자로 써 주세요.");
  if (due && !isDay(due)) return keep("마감일 형식이 올바르지 않아요.");
  if (who && roleIn(teamId, who) !== "owner" && roleIn(teamId, who) !== "member") return keep("모둠원만 맡을 수 있어요.");
  db.prepare("INSERT INTO tasks (team_id, title, assignee_id, due, created_by) VALUES (?, ?, ?, ?, ?)").run(
    teamId, title, who, due || null, user.id,
  );
  logActivity(teamId, user.id, "task.add", title);
  onTaskAssigned(teamId, user.id, who, title, due || null);
  publish(teamId, { type: "docs" });
  revalidatePath(`/teams/${teamId}`);
  return undefined;
}

export async function toggleTask(teamId: number, taskId: number) {
  const user = await teamWriter(teamId);
  if (!user) return;
  const t = db.prepare("SELECT title, done, assignee_id FROM tasks WHERE id = ? AND team_id = ?").get(taskId, teamId) as
    | { title: string; done: number; assignee_id: number | null }
    | undefined;
  if (!t) return;
  if (t.done) db.prepare("UPDATE tasks SET done = 0, done_by = NULL, done_at = NULL, seen_by = NULL WHERE id = ?").run(taskId);
  else {
    const seen = t.assignee_id && t.assignee_id !== user.id ? user.id : null; // 남의 일을 끝냈다고 눌렀으면 본 것이다
    db.prepare("UPDATE tasks SET done = 1, done_by = ?, done_at = datetime('now'), seen_by = ? WHERE id = ?").run(user.id, seen, taskId);
    logActivity(teamId, user.id, "task.done", t.title);
  }
  publish(teamId, { type: "docs" });
  revalidatePath(`/teams/${teamId}`);
  revalidatePath("/teams");
}

/** 실험, 조사처럼 앱 밖에서 한 일을 적는다. 끝낸 할 일로 남고, 다른 모둠원이 확인해 준다 */
export async function addDeed(teamId: number, _: FormState, form: FormData): Promise<FormState> {
  const user = await teamWriter(teamId);
  if (!user) return { error: "모둠원만 적을 수 있어요." };
  const title = str(form, "title");
  const day = str(form, "day") || today();
  const keep = (m: string) => fail(form, m, ["title", "day"]);
  if (!title || title.length > 100) return keep("무엇을 했는지 1~100자로 써 주세요.");
  if (!isDay(day) || day > today()) return keep("한 날은 오늘까지만 고를 수 있어요.");
  db.prepare("INSERT INTO tasks (team_id, title, assignee_id, created_by, done, done_by, done_at) VALUES (?, ?, ?, ?, 1, ?, ?)").run(
    teamId, title, user.id, user.id, user.id, `${day} 03:00:00`, // 한국 시간 낮 12시
  );
  logActivity(teamId, user.id, "task.did", `${title} (${Number(day.slice(5, 7))}월 ${Number(day.slice(8))}일)`);
  onDeed(teamId, user.id, title);
  publish(teamId, { type: "docs" });
  revalidatePath(`/teams/${teamId}/contrib`);
  return undefined;
}

/** 모둠원이 한 일이 맞다고 확인한다. 자기 일은 자기가 확인할 수 없다 */
export async function seeTask(teamId: number, taskId: number) {
  const user = await teamWriter(teamId);
  if (!user) return;
  db.prepare("UPDATE tasks SET seen_by = ?1 WHERE id = ?2 AND team_id = ?3 AND done = 1 AND COALESCE(assignee_id, done_by) != ?1").run(user.id, taskId, teamId);
  revalidatePath(`/teams/${teamId}/contrib`);
}

export async function removeTask(teamId: number, taskId: number) {
  const user = await teamWriter(teamId);
  if (!user) return;
  db.prepare("DELETE FROM tasks WHERE id = ? AND team_id = ?").run(taskId, teamId);
  publish(teamId, { type: "docs" });
  revalidatePath(`/teams/${teamId}`);
}

/* ---------- 알림 ---------- */

export async function readAllNotices() {
  const user = await requireUser();
  markRead(user.id);
  revalidatePath("/notifications");
}

/** 산 사람이 직접 환불한다 */
export async function refundOrder(orderId: string, _: FormState): Promise<FormState> {
  const user = await requireUser();
  const order = getOrder(orderId);
  if (!order || order.user_id !== user.id) return { error: "산 사람만 환불할 수 있어요." };
  const error = await refund(order);
  revalidatePath(`/teams/${order.team_id}/pass`);
  return error ? { error } : { message: "환불했어요. 카드사에 따라 3~7일 뒤에 반영돼요." };
}

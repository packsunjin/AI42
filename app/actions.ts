"use server";

import { redirect } from "next/navigation";
import { limitsFor, LIMITS, usePass } from "@/lib/plan";
import { kindOf } from "@/lib/templates";
import { getDoc, initDoc, removeDoc, restoreVersion, saveVersion } from "@/lib/docs";
import { toB64 } from "@/lib/b64";
import { headers } from "next/headers";
import { clientIp, enterTeam, onward, SLOW_DOWN } from "@/lib/enter";
import { fail, str, type FormState } from "@/lib/form";
import { createToken, deleteToken } from "@/lib/tokens";
import { revalidatePath } from "next/cache";
import { all, db, logActivity } from "@/lib/db";
import { createSession, destroySession, hashPassword, requireUser, safeNext, verifyPassword } from "@/lib/auth";
import { archivedAt, newInviteCode, roleIn, TEACHER_READ_ONLY } from "@/lib/teams";
import { publish } from "@/lib/events";
import { saveNow } from "@/lib/cloud";
import { getOrder, refund } from "@/lib/orders";
import { tooMany } from "@/lib/limit";
import { randomBytes } from "node:crypto";
import { classFor, createClass, linkTeam, toggleSession } from "@/lib/classes";
import { importText } from "@/lib/importDoc";
import { fitForm } from "@/lib/formFit";
import { markRead, notify, onDeed, onTaskAssigned, today } from "@/lib/notify";
import { peerReport } from "@/lib/peer";
import { renewCalToken } from "@/lib/cal";
import { addMeet, dropMeet } from "@/lib/meet";
import { postMessage } from "@/lib/collab";
import { messageById } from "@/lib/messages";
import { whenLabel } from "@/lib/when";
import { findTopic, topicBody } from "@/lib/topics";

export type { FormState };

const isDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !!Date.parse(s);

type Account = { id: number; password_hash: string };

export async function signup(next: string, _: FormState, form: FormData): Promise<FormState> {
  const name = str(form, "name");
  const email = str(form, "email").toLowerCase();
  const password = String(form.get("password") ?? "");
  const err = (msg: string) => fail(form, msg, ["name", "email"]);
  if (!name || name.length > 30) return err("이름을 1~30자로 입력해 주세요.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return err("이메일 형식이 올바르지 않아요.");
  if (password.length < 8) return err("비밀번호는 8자 이상이어야 해요.");
  if (tooMany(`signup:${await clientIp()}`, 300, 60)) return err("가입을 너무 많이 시도했어요. 한 시간 뒤에 다시 해 주세요.");
  const old = db.prepare("SELECT id, password_hash FROM users WHERE email = ?").get(email) as Account | undefined;
  let id = old?.id ?? 0;
  if (old) {
    // 이미 가입한 걸 잊고 다시 가입하는 사람: 비밀번호가 맞으면 그냥 들여보낸다
    if (tooMany(`login:${await clientIp()}:${email}`, 10, 10)) return err(SLOW_DOWN);
    if (!verifyPassword(password, old.password_hash)) return err("이미 가입한 이메일이에요. 아래 '로그인'을 눌러 들어가 주세요.");
    await createSession(old.id);
  } else {
    const { lastInsertRowid } = db
      .prepare("INSERT INTO users (email, name, password_hash) VALUES (?, ?, ?)")
      .run(email, name, hashPassword(password));
    id = Number(lastInsertRowid);
    await createSession(id);
    await saveNow();
  }
  redirect(onward(id, next));
}

export async function login(next: string, _: FormState, form: FormData): Promise<FormState> {
  const email = str(form, "email").toLowerCase();
  const password = String(form.get("password") ?? "");
  if (tooMany(`login:${await clientIp()}:${email}`, 10, 10)) return fail(form, SLOW_DOWN, ["email"]);
  const user = db.prepare("SELECT id, password_hash FROM users WHERE email = ?").get(email) as Account | undefined;
  if (!user) return fail(form, "이 이메일로 가입한 계정이 없어요. 오타가 없는지 보고, 처음이면 아래 '회원가입'을 눌러 주세요.", ["email"]);
  if (!verifyPassword(password, user.password_hash)) return fail(form, "비밀번호가 틀렸어요. 한글로 입력되거나 Caps Lock이 켜져 있지 않은지 확인해 주세요.", ["email"]);
  await createSession(user.id, form.has("shared"));
  redirect(onward(user.id, next));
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
  if (!name || name.length > 50) return err("모둠 이름을 1~50자로 적어 주세요.");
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

/** link: 초대 링크의 코드. 비어 있으면 적은 코드를 본다 */
export async function joinTeam(link: string, _: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const id = enterTeam(user.id, link || str(form, "code"));
  if (typeof id === "string") return fail(form, id, ["code"]);
  revalidatePath("/teams");
  redirect(`/teams/${id}`);
}

/** 팀 페이지에서 createDoc.bind(null, teamId) 로 쓴다. */
export async function createDoc(teamId: number, _: FormState, form: FormData, start?: (body: string) => string): Promise<FormState> {
  const user = await requireUser();
  const role = roleIn(teamId, user.id);
  if (!role) return { error: "모둠을 찾을 수 없어요. 내 모둠에서 다시 골라 주세요." };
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
  // 받은 양식(한글·워드)을 올리면 그 칸대로 시작한다. 안내 문구는 빈 칸의 흐린 안내로 (아무의 기여로도 세지 않음)
  const file = form.get("file");
  let body = typeof start === "function" ? start(kind.body) : kind.body;
  let guide = "";
  if (file instanceof File && file.size > 0) {
    const r = await importText(file);
    if ("error" in r) return fail(form, r.error, ["title", "kind"]);
    const fit = fitForm(r.text);
    body = fit.body;
    if (Object.keys(fit.guide).length) guide = JSON.stringify(fit.guide);
  }
  const { lastInsertRowid } = db
    .prepare("INSERT INTO docs (team_id, title, creator_id, kind, due, guide) VALUES (?, ?, ?, ?, ?, ?)")
    .run(teamId, title, user.id, kind.id, due || null, guide);
  initDoc(Number(lastInsertRowid), body);
  logActivity(teamId, user.id, "doc.create", title);
  publish(teamId, { type: "docs" });
  redirect(`/docs/${lastInsertRowid}`);
}

/** 홈의 큰 칸: 최근 모둠에 보고서를, 모둠이 없으면 그 이름으로 모둠을 만든다 */
export async function startHome(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const q = str(form, "q");
  const back = (r: FormState) => (r ? { ...r, values: { q, kind: str(form, "kind") } } : r);
  const t = db
    .prepare(
      `SELECT m.team_id AS id FROM team_members m WHERE m.user_id = ? AND m.role != 'teacher'
       ORDER BY (SELECT MAX(a.created_at) FROM activity a WHERE a.team_id = m.team_id) DESC, m.team_id DESC LIMIT 1`,
    )
    .get(user.id) as { id: number } | undefined;
  if (t) {
    form.set("title", q);
    return back(await createDoc(t.id, _, form));
  }
  form.set("name", q);
  return back(await createTeam(_, form));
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
  const c = classFor(classId, user.id);
  if (!c || c.archived_at) return; // 학년 끝낸 수업은 수업 시작 안 됨
  toggleSession(classId);
  revalidatePath(`/classes/${classId}`);
}

/** 팀장만 모둠을 수업에 연결할 수 있다 */
export async function linkClass(teamId: number, _: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  if (roleIn(teamId, user.id) !== "owner") return { error: "모둠장만 수업에 연결할 수 있어요." };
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

/** 자유 문서에서 양식을 고르면 종류를 바꾼다. 소제목(칸)은 편집기가 글에 넣는다 (components/DocEditor.tsx 의 "칸 넣기") */
export async function setDocKind(docId: number, kind: string): Promise<string> {
  const c = await docFor(docId);
  if (!c) return "이 문서를 고칠 수 없어요.";
  db.prepare("UPDATE docs SET kind = ? WHERE id = ?").run(kindOf(kind).id, docId);
  publish(c.doc.team_id, { type: "docs" });
  revalidatePath(`/docs/${docId}`);
  return "";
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

/** 채점 기준표 (lib/rubric.ts 가 읽는다). 빈 글이면 지운다 */
export async function saveRubric(docId: number, text: string): Promise<string | null> {
  const c = await docFor(docId);
  if (!c) return "이 문서를 고칠 수 없어요.";
  const t = String(text ?? "").replace(/\r/g, "").trim().slice(0, 6000);
  db.prepare("UPDATE docs SET rubric = ? WHERE id = ?").run(t, docId);
  revalidatePath("/teams", "layout");
  revalidatePath(`/docs/${docId}`);
  return null;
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
  const t = db.prepare("SELECT title, done, assignee_id, done_msg FROM tasks WHERE id = ? AND team_id = ?").get(taskId, teamId) as
    | { title: string; done: number; assignee_id: number | null; done_msg: number | null }
    | undefined;
  if (!t) return;
  if (t.done) {
    db.prepare("UPDATE tasks SET done = 0, done_by = NULL, done_at = NULL, seen_by = NULL, done_msg = NULL WHERE id = ?").run(taskId);
    if (t.done_msg) publish(teamId, { type: "message", message: messageById(t.done_msg) }); // 채팅 아래 "끝냄" 줄도 지운다
  } else {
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

/** 서로 평가를 낸다 (다시 내면 고친다). 지금 모둠에 있는 학생 모두(나도) 세 가지를 다 골라야 한다 */
export async function savePeer(teamId: number, _: FormState, form: FormData): Promise<FormState> {
  const user = await teamWriter(teamId);
  if (!user) return { error: "모둠원만 낼 수 있어요." };
  const rows = peerReport(teamId).lines.map((m) => ({ id: m.id, s: [0, 1, 2].map((k) => Number(form.get(`s${k}-${m.id}`))), note: str(form, `note-${m.id}`).slice(0, 100) }));
  if (rows.some((r) => r.s.some((n) => ![1, 2, 3].includes(n)))) return { error: "모둠원마다 세 가지를 다 골라 주세요." };
  const put = db.prepare(
    `INSERT INTO peer_reviews (team_id, from_id, to_id, a, b, c, note) VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (team_id, from_id, to_id) DO UPDATE SET a = excluded.a, b = excluded.b, c = excluded.c, note = excluded.note, updated_at = datetime('now')`,
  );
  for (const r of rows) put.run(teamId, user.id, r.id, r.s[0], r.s[1], r.s[2], r.note);
  revalidatePath(`/teams/${teamId}/contrib`);
  return { message: "냈어요. 다시 내면 고쳐져요." };
}

/** 모일 시간 정하기. pick: 추천한 때 ("2026-12-28|14|17"), 없으면 직접 고른 day, from, to */
export async function setMeet(teamId: number, _: FormState, form: FormData): Promise<FormState> {
  const user = await teamWriter(teamId);
  if (!user) return { error: "모둠원만 정할 수 있어요." };
  const [day, from, to] = str(form, "pick") ? str(form, "pick").split("|") : [str(form, "day"), str(form, "from"), str(form, "to")];
  if (!day) return { error: "언제 모일지 골라 주세요." };
  const place = str(form, "place");
  const m = addMeet(teamId, user.id, day, Number(from), Number(to), place);
  if (typeof m === "string") return fail(form, m, ["day", "from", "to", "place"]);
  const when = whenLabel(m.day, m.from, m.to) + (m.place ? `, ${m.place}` : "");
  postMessage(teamId, user.id, `모일 시간을 정했어요: ${when}`, false);
  notify(students(teamId, user.id), teamId, "meet", `${user.name}님이 모일 시간을 정했어요: ${when}`, `/teams/${teamId}/meet`);
  revalidatePath(`/teams/${teamId}`);
  revalidatePath(`/teams/${teamId}/meet`);
  return { message: `정했어요: ${when}. 모둠원에게 알렸고 폰 달력에도 들어가요.` };
}

export async function cancelMeet(teamId: number, meetId: number) {
  const user = await teamWriter(teamId);
  if (!user) return;
  const m = dropMeet(teamId, user.id, meetId);
  if (!m) return;
  const when = whenLabel(m.day, m.from, m.to);
  postMessage(teamId, user.id, `모임을 취소했어요: ${when}`, false);
  notify(students(teamId, user.id), teamId, "meet", `${user.name}님이 모임을 취소했어요: ${when}`, `/teams/${teamId}/meet`);
  revalidatePath(`/teams/${teamId}`);
  revalidatePath(`/teams/${teamId}/meet`);
}

/** 나 빼고 모둠 학생들 */
const students = (teamId: number, me: number) => all<{ id: number }>("SELECT user_id id FROM team_members WHERE team_id = ? AND role != 'teacher' AND user_id != ?", teamId, me).map((m) => m.id);

/** 선생님: 아직 서로 평가를 안 낸 학생에게 알린다 (하루 한 번) */
export async function askPeer(teamId: number, _: FormState): Promise<FormState> {
  const user = await requireUser();
  if (roleIn(teamId, user.id) !== "teacher") return { error: "선생님만 할 수 있어요." };
  const p = peerReport(teamId);
  const ids = p.missing.map((m) => m.id);
  if (!ids.length) return { message: "모두 냈어요." };
  const n = notify(ids, teamId, "peer", `${user.name} 선생님이 서로 평가를 내 달래요. 모둠원마다 세 가지를 골라 주세요.`, `/teams/${teamId}/contrib#peer`, `peer:${today()}`);
  return n ? { message: `${n}명에게 알렸어요.` } : { error: "오늘은 이미 알렸어요." };
}

export async function removeTask(teamId: number, taskId: number) {
  const user = await teamWriter(teamId);
  if (!user) return;
  const t = db.prepare("SELECT msg_id, done_msg FROM tasks WHERE id = ? AND team_id = ?").get(taskId, teamId) as
    | { msg_id: number | null; done_msg: number | null }
    | undefined;
  db.prepare("DELETE FROM tasks WHERE id = ? AND team_id = ?").run(taskId, teamId);
  for (const m of [t?.msg_id, t?.done_msg]) if (m) publish(teamId, { type: "message", message: messageById(m) }); // 채팅 아래 줄도 지운다
  publish(teamId, { type: "docs" });
  revalidatePath(`/teams/${teamId}`);
}

/* ---------- 알림 ---------- */

/** 폰 달력 주소 바꾸기: 예전 주소로 넣은 달력은 더 안 바뀐다 */
export async function renewCal() {
  const user = await requireUser();
  renewCalToken(user.id);
  revalidatePath("/notifications");
  revalidatePath("/settings");
}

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

/* ---------- 희망 진로, 주제 찾기 (lib/topics.ts) ---------- */

/** 희망 진로 두 개까지. users.career 에 "의학, 컴퓨터공학"처럼 (키워드 우주의 진로 별도 같은 칸) */
export async function setCareers(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const list = [...new Set([str(form, "c1"), str(form, "c2")].map((x) => x.replace(/[,，]/g, " ").trim().slice(0, 18)).filter(Boolean))];
  const v = list.join(", ");
  db.prepare("UPDATE users SET career = ? WHERE id = ?").run(v, user.id);
  revalidatePath("/settings");
  revalidatePath("/topics");
  return { message: v ? "저장했어요." : "지웠어요.", values: { c1: list[0] ?? "", c2: list[1] ?? "" } };
}

/** 주제 찾기에서 고른 모둠에 그 제목으로 보고서 */
export async function topicDoc(_: FormState, form: FormData): Promise<FormState> {
  const team = Number(str(form, "team"));
  if (!team) return { error: "모둠을 골라 주세요." };
  // 고른 주제로 첫 칸(과목, 탐구 질문, 방법, 더 해 볼 것)을 채워 시작한다
  const t = findTopic(str(form, "title"), str(form, "subject"), str(form, "career"));
  return createDoc(team, _, form, t ? (body) => topicBody(body, t) : undefined);
}

/* ---------- 일정 짜기 (lib/schedule.ts): 내는 날에서 거꾸로 센 단계를 할 일로 ---------- */

/** 미리 본 단계를 할 일로 넣는다. 이미 넣은 보고서면 다시 넣지 않는다. 못 넣으면 까닭 */
export async function addPlan(teamId: number, docId: number, rows: { title: string; day: string; who: number | null }[]): Promise<string | null> {
  const user = await teamWriter(teamId);
  if (!user) return "할 일을 만들 수 없어요.";
  const doc = getDoc(docId);
  if (!doc || doc.team_id !== teamId) return "이 보고서를 찾을 수 없어요.";
  if (db.prepare("SELECT 1 FROM tasks WHERE plan_doc = ? LIMIT 1").get(docId)) return "이미 할 일로 넣었어요.";
  const list = (Array.isArray(rows) ? rows : []).slice(0, 20).map((r) => ({
    title: String(r?.title ?? "").trim().slice(0, 100),
    day: isDay(String(r?.day ?? "")) ? String(r.day) : null,
    who: r?.who && ["owner", "member"].includes(roleIn(teamId, Number(r.who)) ?? "") ? Number(r.who) : null,
  })).filter((r) => r.title);
  if (!list.length) return "넣을 단계가 없어요.";
  const ins = db.prepare("INSERT INTO tasks (team_id, title, assignee_id, due, created_by, plan_doc) VALUES (?, ?, ?, ?, ?, ?)");
  const told = new Set<number | null>(); // 알림은 사람마다 첫 단계 하나만
  for (const r of list) {
    const title = `${doc.title.slice(0, 40)}: ${r.title}`.slice(0, 100);
    ins.run(teamId, title, r.who, r.day, user.id, docId);
    if (!told.has(r.who)) onTaskAssigned(teamId, user.id, r.who, title, r.day);
    told.add(r.who);
  }
  logActivity(teamId, user.id, "task.add", `${doc.title} 일정 ${list.length}개`);
  publish(teamId, { type: "docs" });
  revalidatePath(`/teams/${teamId}`, "layout");
  revalidatePath("/teams");
  return null;
}

// ── 친구 읽기 (lib/peerRead.ts): 칸마다 의견, 다 읽으면 한 일로 ──
export async function peerNote(docId: number, index: number, title: string, kind: string, body: string): Promise<{ error: string } | { note: import("@/lib/peerRead").PeerNote }> {
  const { addPeerNote } = await import("@/lib/peerRead");
  const doc = getDoc(docId);
  const user = doc ? await teamWriter(doc.team_id) : null;
  if (!doc || !user) return { error: "모둠원만 의견을 남길 수 있어요." };
  const res = addPeerNote(doc, user.id, Number(index), String(title), kind as import("@/lib/peerRead").PeerKind, String(body ?? ""));
  if (typeof res === "string") return { error: res };
  return { note: res };
}

export async function peerFinish(docId: number, read: number): Promise<{ error: string } | { title: string }> {
  const { finishPeerRead } = await import("@/lib/peerRead");
  const doc = getDoc(docId);
  const user = doc ? await teamWriter(doc.team_id) : null;
  if (!doc || !user) return { error: "모둠원만 읽을 수 있어요." };
  const title = finishPeerRead(doc, user.id, Math.max(0, Math.min(200, Number(read) || 0)));
  revalidatePath(`/teams/${doc.team_id}/contrib`);
  return { title };
}

/* ── 선생님: 한 번에 피드백 (lib/teacher.ts). 소제목마다 단 말을 그 소제목을 인용한 피드백 댓글로 ── */
export async function sendTeacherFeedback(classId: number, docId: number, items: { quote: string; body: string }[]): Promise<{ sent: number } | { error: string }> {
  const user = await requireUser();
  const { classDoc } = await import("@/lib/teacher");
  const { addComment } = await import("@/lib/collab");
  const doc = classFor(classId, user.id) ? classDoc(classId, docId) : null;
  if (!doc || roleIn(doc.team_id, user.id) !== "teacher") return { error: "이 보고서에 피드백을 남길 수 없어요." };
  if (archivedAt(doc.team_id)) return { error: "학년을 끝낸 모둠이에요. 피드백은 더 남길 수 없어요." };
  const list = (Array.isArray(items) ? items : []).slice(0, 40).map((x) => ({ quote: String(x?.quote ?? "").slice(0, 300), body: String(x?.body ?? "").trim() })).filter((x) => x.body);
  if (!list.length) return { error: "남길 말을 적어 주세요." };
  for (const x of list) {
    const res = addComment(doc, user.id, x.body, x.quote, false);
    if (typeof res === "string") return { error: res };
  }
  revalidatePath(`/classes/${classId}`);
  return { sent: list.length };
}

/* ── 학교 이름과 학년 끝내기 (lib/school.ts) ── */
/** 설정 > 일반: 내 학교 (선택). 다른 AI에 보낼 때 가린다 */
export async function setSchool(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const { setMySchool } = await import("@/lib/school");
  setMySchool(user.id, str(form, "school"));
  revalidatePath("/settings");
  return { message: str(form, "school") ? "저장했어요." : "지웠어요.", values: { school: str(form, "school") } };
}

/** 수업 화면: 선생님이 학교 이름을 적는다 */
export async function setClassSchoolAction(classId: number, _: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const { setClassSchool } = await import("@/lib/school");
  if (!setClassSchool(classId, user.id, str(form, "school"))) return { error: "이 수업을 고칠 수 없어요." };
  revalidatePath(`/classes/${classId}`);
  return { message: "저장했어요.", values: { school: str(form, "school") } };
}

/** 학년 끝내기 (on) / 되살리기. 팀장만 */
export async function archiveTeam(teamId: number, on: boolean) {
  const user = await requireUser();
  const { realRoleIn } = await import("@/lib/teams");
  const { setArchived } = await import("@/lib/school");
  if (realRoleIn(teamId, user.id) !== "owner") return;
  setArchived(teamId, on);
  logActivity(teamId, user.id, on ? "team.archive" : "team.unarchive", "");
  revalidatePath("/", "layout");
  redirect(`/teams/${teamId}`);
}
/* ── 학교 이름과 학년 끝내기 끝 ── */

/* ── AX: 선생님 링크로 들어간 모둠을 내 수업에 넣기 ── */
/** 학생이 보낸 선생님 링크로 들어간 모둠(아직 어느 수업에도 없는 것)을 선생님이 자기 수업에 넣는다 */
export async function addTeamToClass(classId: number, teamId: number) {
  const user = await requireUser();
  const { realRoleIn } = await import("@/lib/teams");
  const c = classFor(classId, user.id);
  const t = db.prepare("SELECT class_id FROM teams WHERE id = ?").get(teamId) as { class_id: number | null } | undefined;
  if (!c || !t || t.class_id || realRoleIn(teamId, user.id) !== "teacher") return;
  linkTeam(teamId, user.id, c.code);
  revalidatePath("/", "layout");
}
/* ── AX 끝 ── */

/* ── BE r24: 학년 끝 수업 보관 (classes.archived_at) ── */
/** 선생님이 학년을 끝낸 수업을 보관하거나 (on) 되살린다. 보관하면 수업 시간도 끝내고, 그 코드로는 새 모둠이 못 들어온다 */
export async function archiveClass(classId: number, on: boolean) {
  const user = await requireUser();
  if (!classFor(classId, user.id)) return;
  db.prepare("UPDATE classes SET archived_at = ? WHERE id = ? AND teacher_id = ?").run(on ? new Date().toISOString() : null, classId, user.id);
  if (on) db.prepare("UPDATE class_sessions SET ended_at = datetime('now') WHERE class_id = ? AND ended_at IS NULL").run(classId);
  revalidatePath("/", "layout");
}
/* ── BE r24 끝 ── */

import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { all, db, get } from "./db";
import { scrub } from "./learnPii";
import { LEARN_VERSION, type LearnSample } from "./learnTypes";

/*
 * 글자리 AI 학습 고리. 켠 사람의 짧은 답 짝만 모은다. 기본은 꺼짐.
 * 표본에는 사람·모둠·문서 번호가 없다. pkey(가명 열쇠)는 끄거나 탈퇴할 때 지우려고만 쓰고 밖으로 내보내지 않는다.
 */

const DAILY = 60; // 한 사람이 하루에 보내는 수
const MAX = 300; // 글 한 칸 길이

function secret(): Buffer {
  const row = get<{ value: string }>("SELECT value FROM app_keys WHERE name = 'learn'");
  if (row) return Buffer.from(row.value, "hex");
  db.prepare("INSERT OR IGNORE INTO app_keys (name, value) VALUES ('learn', ?)").run(randomBytes(32).toString("hex"));
  return Buffer.from(get<{ value: string }>("SELECT value FROM app_keys WHERE name = 'learn'")!.value, "hex");
}
const pkeyOf = (userId: number) => createHmac("sha256", secret()).update(String(userId)).digest("hex");

/** asked: 한 번이라도 골랐는지 (다시 묻지 않으려고) */
export function learnState(userId: number) {
  const r = get<{ on_: number }>("SELECT on_ FROM learn_consent WHERE user_id = ?", userId);
  return { on: r?.on_ === 1, asked: !!r };
}

/** 켜기·끄기. 끄면 보낸 것을 바로 지운다 */
export function setLearn(userId: number, on: boolean) {
  db.prepare("INSERT INTO learn_consent (user_id, on_, version, at) VALUES (?, ?, ?, datetime('now')) ON CONFLICT(user_id) DO UPDATE SET on_ = excluded.on_, version = excluded.version, at = excluded.at").run(userId, on ? 1 : 0, LEARN_VERSION);
  if (!on) db.prepare("DELETE FROM learn_samples WHERE pkey = ?").run(pkeyOf(userId));
}

/** 탈퇴: 동의 기록과 보낸 것 모두 */
export function eraseLearn(userId: number) {
  db.prepare("DELETE FROM learn_samples WHERE pkey = ?").run(pkeyOf(userId));
  db.prepare("DELETE FROM learn_consent WHERE user_id = ?").run(userId);
}

/** 모둠 사람(선생님 포함)과 내 이름: 서버에서 한 번 더 가릴 때 */
function roster(userId: number): string[] {
  return all<{ name: string }>(
    "SELECT DISTINCT u.name FROM team_members me JOIN team_members tm ON tm.team_id = me.team_id JOIN users u ON u.id = tm.user_id WHERE me.user_id = ?1 UNION SELECT name FROM users WHERE id = ?1",
    userId,
  ).map((r) => r.name);
}

const str = (v: unknown, n = MAX) => (typeof v === "string" ? v.slice(0, n) : "");

/** 받은 것을 정해진 칸만 남기고 다시 가린다. 이상하면 null */
function clean(raw: unknown, names: string[]): LearnSample | null {
  const d = raw as Record<string, unknown> | null;
  const s = (v: unknown, n?: number) => scrub(str(v, n), names);
  if (d?.kind === "polish") {
    const choice = d.choice as "ai" | "mine" | "edit";
    if (choice !== "ai" && choice !== "mine" && choice !== "edit") return null;
    const x = { kind: "polish" as const, rough: s(d.rough), ai: s(d.ai), choice, final: s(d.final), model: str(d.model, 40).replace(/[^\w.-]/g, ""), doc: s(d.doc, 20), section: s(d.section, 40) };
    return x.rough && x.ai ? x : null;
  }
  if (d?.kind === "criteria") {
    const x = { kind: "criteria" as const, before: s(d.before), item: s(d.item, 40), question: s(d.question, 200), answer: s(d.answer), after: s(d.after), dismissed: d.dismissed === true };
    return x.item && (x.dismissed || x.answer) ? x : null;
  }
  return null;
}

/** 표본 하나 저장. 켠 사람만. 12개월 지난 것은 이때 지운다 */
export function addSample(userId: number, raw: unknown): "ok" | "off" | "bad" | "full" {
  if (!learnState(userId).on) return "off";
  const x = clean(raw, roster(userId));
  if (!x) return "bad";
  const pkey = pkeyOf(userId);
  if (get<{ n: number }>("SELECT COUNT(*) n FROM learn_samples WHERE pkey = ? AND created_at >= date('now')", pkey)!.n >= DAILY) return "full";
  db.prepare("DELETE FROM learn_samples WHERE created_at < datetime('now', '-12 months')").run();
  const { kind, ...data } = x;
  db.prepare("INSERT INTO learn_samples (pkey, kind, data) VALUES (?, ?, ?)").run(pkey, kind, JSON.stringify(data));
  return "ok";
}

/** 내보내기 열쇠가 맞는지. 환경 변수가 없으면 늘 false */
export function exportAllowed(auth: string | null): boolean {
  const want = process.env.LEARN_EXPORT_TOKEN;
  const got = auth?.replace(/^Bearer\s+/i, "") ?? "";
  if (!want || !got) return false;
  const a = Buffer.from(want), b = Buffer.from(got);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** JSONL. pkey 없이, 날짜는 달까지만 */
export function exportLines(): string {
  db.prepare("DELETE FROM learn_samples WHERE created_at < datetime('now', '-12 months')").run();
  return all<{ kind: string; data: string; month: string }>("SELECT kind, data, substr(created_at, 1, 7) month FROM learn_samples ORDER BY id")
    .map((r) => JSON.stringify({ kind: r.kind, month: r.month, ...JSON.parse(r.data) }))
    .join("\n");
}

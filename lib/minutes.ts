import "server-only";
import { all, db, get, logActivity } from "./db";
import { today } from "./notify";
import { dayLabel, hourLabel } from "./when";

/*
 * 채팅으로 회의록 (AI 없이 규칙으로). 고른 때의 모둠 채팅에서
 *   정한 것: "정했다", "하자", "결정", "~로 가자", "하기로 했어", 또는 "~할까?"에 다른 친구가 "좋아"
 *   맡은 일: 채팅에서 뽑힌 할 일 (lib/chatTask.ts 가 tasks.msg_id 로 남긴 것)과 끝낸 일
 *   남은 질문: ?로 끝났는데 다른 친구 대답이 없는 것
 *   공유한 자료: 채팅의 주소와 그때 올린 파일
 * 을 모아 짧은 글로 만든다. 모둠이 고쳐서 저장한다 (team_minutes).
 * 시간은 한국 시간으로 고르고, messages.created_at 은 UTC 라 9시간을 뺀다.
 */

export type Kind = "today" | "last" | "pick";
export type Draft = { text: string; day: string; from: string; to: string; n: number };
export type MinutesRow = { id: number; day: string; body: string; editor: string | null; updated_at: string };

type Msg = { id: number; user_id: number; name: string; body: string; at: string };

const pad = (n: number) => String(n).padStart(2, "0");
const sql = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
/** 한국 날짜·시 → UTC "YYYY-MM-DD HH:MM:SS" */
const utcOf = (day: string, h: number) => sql(new Date(Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10), h - 9)));
/** UTC "YYYY-MM-DD HH:MM:SS" → 한국 시간 Date (getUTC* 로 읽는다) */
const kst = (s: string) => new Date(Date.parse(s.replace(" ", "T") + "Z") + 9 * 3600e3);
const kstDay = (s: string) => kst(s).toISOString().slice(0, 10);
const DAY = /^\d{4}-\d\d-\d\d$/;

/** 고른 때 → UTC 범위. 마지막 모임: 모일 시간에 잡은 지난 모임 (앞뒤 1시간), 없으면 마지막으로 몰아서 이야기한 때 */
export function rangeOf(teamId: number, kind: Kind, a = "", b = ""): { from: string; to: string } | null {
  const t = today();
  if (kind === "today") return { from: utcOf(t, 0), to: utcOf(t, 24) };
  if (kind === "pick") {
    if (!DAY.test(a)) return null;
    const end = DAY.test(b) && b >= a ? b : a;
    return { from: utcOf(a, 0), to: utcOf(end, 24) };
  }
  const h = Number(new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Seoul", hour: "numeric", hourCycle: "h23" }).format(new Date()));
  const meet = get<{ day: string; from_h: number; to_h: number }>(
    "SELECT day, from_h, to_h FROM meets WHERE team_id = ? AND (day < ? OR (day = ? AND from_h <= ?)) ORDER BY day DESC, from_h DESC LIMIT 1",
    teamId, t, t, h,
  );
  if (meet) {
    const r = { from: utcOf(meet.day, meet.from_h - 1), to: utcOf(meet.day, meet.to_h + 1) };
    if (get("SELECT 1 FROM messages WHERE team_id = ? AND created_at >= ? AND created_at < ?", teamId, r.from, r.to)) return r;
  }
  // 채팅이 3시간 넘게 끊긴 곳까지 거슬러 올라간다
  const ms = all<{ at: string }>("SELECT created_at at FROM messages WHERE team_id = ? ORDER BY id DESC LIMIT 400", teamId);
  if (!ms.length) return null;
  let from = ms[0].at;
  for (let i = 1; i < ms.length; i++) {
    if (Date.parse(from.replace(" ", "T") + "Z") - Date.parse(ms[i].at.replace(" ", "T") + "Z") > 3 * 3600e3) break;
    from = ms[i].at;
  }
  return { from, to: sql(new Date(Date.parse(ms[0].at.replace(" ", "T") + "Z") + 1000)) };
}

/* ---------- 규칙 ---------- */

const sentences = (body: string) => (body.match(/[^.!?？\n]+[.!?？]*/g) ?? []).map((s) => s.trim()).filter(Boolean);
const tidy = (s: string) => s.replace(/[ㅋㅎㅠㅜ^~!.]+$/g, "").replace(/\s+/g, " ").trim();
const isAsk = (s: string) => /[?？]\s*$/.test(s);
const DECIDE = /(정했|정함|정하자|정하기로|결정|확정|하기로|기로\s?(?:했|함|하자)|(?:으로|로)\s?(?:가자|하자|갈게|할게|함)|하자$|합시다$)/;
const AGREE = /^(ㅇㅋ|ㅇㅇ|오케이|ok|okay|좋아|좋다|좋네|좋습니다|그래|그러자|그렇게\s?하자|찬성|콜|굿|넵|네|응|웅|동의)/i;
const PROPOSE = /(할까|갈까|어때|어떄|어떨까|괜찮아|좋을까|어떠니|어떻습니까)\s*[?？]*$/;
const NOT_REPLY = /^(몰라|모르겠|글쎄|음+|흠+)/;
const ANSWER = /^(응|어|네|넵|넹|아니|아뇨|ㄴㄴ|ㅇㅇ|ㅇㅋ|그래|좋아|맞아|돼|안\s?돼|\d)/;
const words = (s: string) => s.split(/\s+/).map((w) => w.replace(/(은|는|이|가|을|를|도|로|으로|에|에서|랑|하고)$/, "")).filter((w) => w.length >= 2);
/** 이 말이 그 질문의 대답인가: 질문이 아니고, "응/아니/숫자"로 시작하거나 질문의 낱말이 나온다 */
function answers(q: string, r: string): boolean {
  if (!r || isAsk(r) || NOT_REPLY.test(r)) return false;
  return ANSWER.test(r) || words(q).some((w) => r.includes(w));
}
const URL = /https?:\/\/[^\s<>"')]+/g;

/** 채팅 → 정한 것, 남은 질문, 주소 (node 로 시험하기 쉽게 db 없이) */
export function readChat(ms: Msg[]) {
  const decided: { text: string; who: string }[] = [];
  const open: { text: string; who: string }[] = [];
  const links: { url: string; who: string }[] = [];
  const add = (list: { text: string; who: string }[], text: string, who: string) => {
    if (text.length >= 4 && text.length <= 120 && !list.some((x) => x.text === text)) list.push({ text, who });
  };
  ms.forEach((m, i) => {
    for (const u of m.body.match(URL) ?? []) if (!links.some((l) => l.url === u)) links.push({ url: u.replace(/[.,]+$/, ""), who: m.name });
    const body = m.body.replace(URL, " ");
    const next = ms.slice(i + 1, i + 6).filter((x) => x.user_id !== m.user_id && Date.parse(x.at.replace(" ", "T") + "Z") - Date.parse(m.at.replace(" ", "T") + "Z") < 2 * 3600e3);
    for (const s of sentences(body)) {
      if (isAsk(s)) {
        const q = s.replace(/[?？\s]+$/, "").trim();
        const reply = next[0];
        if (PROPOSE.test(q) && reply && AGREE.test(reply.body.trim())) add(decided, q.replace(/할까$/, "하기").replace(/갈까$/, "가기").replace(PROPOSE, "").trim() || q, m.name);
        else if (!next.some((x) => answers(q, x.body.trim()))) add(open, q + "?", m.name);
        continue;
      }
      const t = tidy(s);
      if (DECIDE.test(t)) add(decided, t, m.name);
    }
  });
  return { decided, open, links };
}

/* ---------- 회의록 만들기 ---------- */

export function draftMinutes(teamId: number, r: { from: string; to: string }): Draft {
  const ms = all<Msg>(
    `SELECT m.id, m.user_id, u.name, m.body, m.created_at at FROM messages m JOIN users u ON u.id = m.user_id
     WHERE m.team_id = ? AND m.created_at >= ? AND m.created_at < ? ORDER BY m.id LIMIT 1500`,
    teamId, r.from, r.to,
  );
  const day = ms.length ? kstDay(ms[0].at) : kstDay(r.from);
  if (!ms.length) return { text: "", day, from: r.from, to: r.to, n: 0 };
  const { decided, open, links } = readChat(ms);
  const ids = ms.map((m) => m.id);
  const q = ids.map(() => "?").join(",");
  const tasks = all<{ title: string; who: string | null; due: string | null; made: number }>(
    `SELECT t.title, u.name who, t.due, (t.msg_id IN (${q})) made FROM tasks t LEFT JOIN users u ON u.id = t.assignee_id
     WHERE t.team_id = ? AND (t.msg_id IN (${q}) OR t.done_msg IN (${q})) ORDER BY t.id`,
    ...ids, teamId, ...ids, ...ids,
  );
  const files = all<{ name: string; who: string }>(
    "SELECT f.name, u.name who FROM files f JOIN users u ON u.id = f.uploader_id WHERE f.team_id = ? AND f.created_at >= ? AND f.created_at < ? ORDER BY f.id",
    teamId, r.from, r.to,
  );
  const people = [...new Set(ms.map((m) => m.name))];
  const h0 = kst(ms[0].at).getUTCHours(), h1 = kst(ms[ms.length - 1].at).getUTCHours() + 1;
  const lastDay = kstDay(ms[ms.length - 1].at);
  const when = lastDay === day ? `${hourLabel(h0)}~${hourLabel(h1)}` : `${dayLabel(lastDay)}까지`;
  const short = (d: string) => `${Number(d.slice(5, 7))}월 ${Number(d.slice(8))}일까지`;
  const out = [`${dayLabel(day)} 회의록`, `참석: ${people.join(", ")}`, `시간: ${when}, 채팅 ${ms.length}개`];
  const part = (head: string, lines: string[]) => lines.length && out.push("", head, ...lines.map((l) => `- ${l}`));
  part("정한 것", decided.map((d) => `${d.text} (${d.who})`));
  part("맡은 일", tasks.filter((t) => t.made).map((t) => [t.title, t.who ?? "맡은 사람 없음", t.due && short(t.due)].filter(Boolean).join(", ")));
  part("끝낸 일", tasks.filter((t) => !t.made).map((t) => `${t.title}${t.who ? ` (${t.who})` : ""}`));
  part("남은 질문", open.map((o) => `${o.text} (${o.who})`));
  part("공유한 자료", [...links.map((l) => `${l.url} (${l.who})`), ...files.map((f) => `${f.name} (${f.who}, 파일)`)]);
  if (out.length === 3) out.push("", "정한 것", "- ");
  return { text: out.join("\n"), day, from: r.from, to: r.to, n: ms.length };
}

/** 수행평가 활동 기록에 붙일 한 단락: 언제, 정한 것, 내가 맡은 일 */
export function recordOf(body: string, me: string): string {
  const lines = body.split("\n").map((l) => l.trim());
  const head = lines[0]?.replace(/\s*회의록$/, "") ?? "";
  // 칸 이름 아래 "- " 줄들. 끝의 "(이름)"은 who 로 따로
  const sec = (name: string) => {
    const at = lines.indexOf(name);
    if (at < 0) return [];
    const end = lines.findIndex((l, i) => i > at && !l.startsWith("-"));
    return lines
      .slice(at + 1, end < 0 ? undefined : end)
      .map((l) => {
        const m = l.replace(/^-\s*/, "").match(/^(.*?)\s*(?:\(([^()]*)\))?$/)!;
        return { text: m[1].trim(), who: m[2] ?? "" };
      })
      .filter((x) => x.text);
  };
  const people = lines.find((l) => l.startsWith("참석:"))?.slice(3).split(",").filter((x) => x.trim()).length ?? 0;
  const decided = sec("정한 것").slice(0, 4).map((x) => x.text);
  const mine = sec("맡은 일").filter((x) => x.text.includes(me)).map((x) => x.text.split(",")[0].trim());
  const did = sec("끝낸 일").filter((x) => x.who === me).map((x) => x.text);
  const out = [`${head} 모둠 회의${people ? `(${people}명)` : ""}에 참여함.`];
  if (decided.length) out.push(`정한 것: ${decided.join("; ")}.`);
  if (mine.length) out.push(`내가 맡은 일: ${mine.join(", ")}.`);
  if (did.length) out.push(`끝낸 일: ${did.join(", ")}.`);
  return out.join(" ");
}

/* ---------- 저장 ---------- */

export const listMinutes = (teamId: number) =>
  all<MinutesRow>(
    `SELECT n.id, n.day, n.body, u.name editor, n.updated_at FROM team_minutes n LEFT JOIN users u ON u.id = n.updated_by
     WHERE n.team_id = ? ORDER BY n.day DESC, n.id DESC`,
    teamId,
  );

export const getMinutes = (teamId: number, id: number) =>
  get<MinutesRow>("SELECT n.id, n.day, n.body, NULL editor, n.updated_at FROM team_minutes n WHERE n.team_id = ? AND n.id = ?", teamId, id);

/** 새로 저장하면 id, 고쳤으면 그 id. 틀리면 에러 문장 */
export function saveMinutes(teamId: number, userId: number, id: number | null, day: string, body: string, from = "", to = ""): number | string {
  body = body.replace(/\r/g, "").trim();
  if (!body) return "회의록이 비어 있어요.";
  if (body.length > 8000) return "8000자까지 저장할 수 있어요.";
  if (!DAY.test(day)) day = today();
  if (id) {
    const r = db.prepare("UPDATE team_minutes SET body = ?, day = ?, updated_by = ?, updated_at = datetime('now') WHERE id = ? AND team_id = ?").run(body, day, userId, id, teamId);
    return r.changes ? id : "회의록을 찾지 못했어요.";
  }
  const r = db
    .prepare("INSERT INTO team_minutes (team_id, day, body, from_at, to_at, created_by, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .run(teamId, day, body, from, to, userId, userId);
  logActivity(teamId, userId, "minutes.add", day);
  return Number(r.lastInsertRowid);
}

export function removeMinutes(teamId: number, id: number) {
  db.prepare("DELETE FROM team_minutes WHERE id = ? AND team_id = ?").run(id, teamId);
}

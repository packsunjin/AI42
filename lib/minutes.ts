import "server-only";
import { all, db, get, logActivity } from "./db";
import { publish } from "./events";
import { today } from "./notify";
import { dueIn } from "./chatTask";
import { attendNames, type Meeting } from "./meetingLines";
import { dayLabel, hourLabel } from "./when";

/*
 * 채팅으로 회의록 (AI 없이 규칙으로). 고른 때의 모둠 채팅에서
 *   정한 것: "정했다", "하자", "결정", "~로 가자", "하기로 했어", 또는 "~할까?"에 다른 친구가 "좋아"
 *   맡은 일: 채팅에서 뽑힌 할 일 (lib/chatTask.ts 가 tasks.msg_id 로 남긴 것)과 끝낸 일
 *   남은 질문: ?로 끝났는데 다른 친구 대답이 없는 것
 *   공유한 자료: 채팅의 주소와 그때 올린 파일
 *   다음 모임: "다음 모임 금요일에", "내일 도서관에서 만나자" 같은 말
 * 을 모아 짧은 글로 만든다. 모둠이 고쳐서 저장하면 보통 회의록(meetings, lib/meeting.ts) 한 장이 된다.
 * (team_minutes 표는 처음에 따로 저장하던 것. 이제 쓰지 않는다)
 * 시간은 한국 시간으로 고르고, messages.created_at 은 UTC 라 9시간을 뺀다.
 */

export type Kind = "today" | "last" | "pick";
export type Draft = { text: string; day: string; from: string; to: string; n: number };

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
const NEXT = /다음\s?(?:모임|회의|만남)|(?:모이자|만나자|모여|만나)$/;
const URL = /https?:\/\/[^\s<>"')]+/g;

/** 채팅 → 정한 것, 남은 질문, 주소 (node 로 시험하기 쉽게 db 없이) */
export function readChat(ms: Msg[]) {
  const decided: { text: string; who: string }[] = [];
  const open: { text: string; who: string }[] = [];
  const links: { url: string; who: string }[] = [];
  let next: { day: string; text: string; who: string } | null = null;
  const add = (list: { text: string; who: string }[], text: string, who: string) => {
    if (text.length >= 4 && text.length <= 120 && !list.some((x) => x.text === text)) list.push({ text, who });
  };
  ms.forEach((m, i) => {
    for (const u of m.body.match(URL) ?? []) if (!links.some((l) => l.url === u)) links.push({ url: u.replace(/[.,]+$/, ""), who: m.name });
    const body = m.body.replace(URL, " ");
    const after = ms.slice(i + 1, i + 6).filter((x) => x.user_id !== m.user_id && Date.parse(x.at.replace(" ", "T") + "Z") - Date.parse(m.at.replace(" ", "T") + "Z") < 2 * 3600e3);
    for (const s of sentences(body)) {
      if (isAsk(s)) {
        const q = s.replace(/[?？\s]+$/, "").trim();
        const reply = after[0];
        if (PROPOSE.test(q) && reply && AGREE.test(reply.body.trim())) add(decided, q.replace(/할까$/, "하기").replace(/갈까$/, "가기").replace(PROPOSE, "").trim() || q, m.name);
        else if (!after.some((x) => answers(q, x.body.trim()))) add(open, q + "?", m.name);
        continue;
      }
      const t = tidy(s);
      if (NEXT.test(t)) {
        const d = dueIn(t, kstDay(m.at));
        if (d.due && d.due > kstDay(m.at)) {
          next = { day: d.due, text: t, who: m.name };
          continue;
        }
      }
      if (DECIDE.test(t)) add(decided, t, m.name);
    }
  });
  return { decided, open, links, next: next as { day: string; text: string; who: string } | null };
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
  const { decided, open, links, next } = readChat(ms);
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
  if (next) part("다음 모임", [`${dayLabel(next.day)}, ${next.text} (${next.who})`]);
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

/* ---------- 저장: 보통 회의록 한 장으로 ---------- */

/** 회의록 글에서 칸 이름 아래 "- " 줄들 */
function section(body: string, name: string): string[] {
  const lines = body.replace(/\r/g, "").split("\n").map((l) => l.trim());
  const at = lines.indexOf(name);
  if (at < 0) return [];
  const end = lines.findIndex((l, i) => i > at && !l.startsWith("-"));
  return lines.slice(at + 1, end < 0 ? undefined : end).map((l) => l.replace(/^-\s*/, "").trim()).filter(Boolean);
}

/** 고친 글 → meetings 한 줄 (참석, 정한 것, 할 일, 다음 회의). 채팅에서 뽑힌 할 일은 이 회의록에 붙인다. 새 회의록 id, 틀리면 에러 문장 */
export function saveAsMeeting(teamId: number, userId: number, day: string, body: string, from = "", to = ""): number | string {
  body = body.replace(/\r/g, "").trim();
  if (!body) return "회의록이 비어 있어요.";
  if (!DAY.test(day)) day = today();
  const crew = all<{ id: number; name: string }>(
    "SELECT u.id, u.name FROM team_members m JOIN users u ON u.id = m.user_id WHERE m.team_id = ? AND m.role != 'teacher'", teamId,
  );
  const said = (body.split("\n").find((l) => l.startsWith("참석:")) ?? "").slice(3).split(",").map((x) => x.trim());
  const attend = crew.filter((c) => said.includes(c.name)).map((c) => c.id).join(",");
  const drop = (l: string) => l.replace(/\s*\([^()]*\)$/, "");
  const block = (head: string, lines: string[]) => (lines.length ? [head, ...lines.map((l) => `- ${l}`)].join("\n") : "");
  const decided = [
    section(body, "정한 것").map((l) => `- ${l}`).join("\n"),
    block("남은 질문", section(body, "남은 질문")),
    block("공유한 자료", section(body, "공유한 자료")),
    block("끝낸 일", section(body, "끝낸 일")),
  ].filter(Boolean).join("\n\n").slice(0, 4000);
  const todo = section(body, "맡은 일").map((l) => `- ${l.replace(/, 맡은 사람 없음/, "")}`).join("\n").slice(0, 3000);
  const nx = section(body, "다음 모임")[0] ?? "";
  const nd = nx ? dueIn(nx.replace(/\s*\([월화수목금토일]\)/, ""), day).due : null;
  const next_what = nx ? drop(nx.replace(/^\d{1,2}월 \d{1,2}일 \([월화수목금토일]\),\s*/, "")).slice(0, 1000) : "";
  const r = db
    .prepare("INSERT INTO meetings (team_id, day, attend, decided, todo, next_day, next_what, created_by, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .run(teamId, day, attend, decided, todo, nd ?? "", next_what, userId, userId);
  const id = Number(r.lastInsertRowid);
  // 고른 때의 채팅에서 뽑힌 할 일 → 이 회의록의 할 일 (할 일 만들기에서 다시 만들지 않게)
  if (from && to)
    db.prepare(
      `UPDATE tasks SET meeting_id = ? WHERE team_id = ? AND meeting_id IS NULL
       AND msg_id IN (SELECT id FROM messages WHERE team_id = ? AND created_at >= ? AND created_at < ?)`,
    ).run(id, teamId, teamId, from, to);
  logActivity(teamId, userId, "meeting.add", dayLabel(day));
  publish(teamId, { type: "meeting", id, by: userId, name: "", field: "day" });
  return id;
}

/** 수행평가 활동 기록 한 단락 (보통 회의록 화면의 복사 단추) */
export function meetingRecord(m: Meeting, crew: { id: number; name: string }[], me: string): string {
  const who = attendNames(m.attend, crew);
  // 정한 것 칸: 맨 앞 "- " 줄들, 그 뒤는 "남은 질문" 같은 이름 붙은 덩이
  const parts = m.decided.split("\n\n");
  const named = (x = "") => /^(남은 질문|공유한 자료|끝낸 일)\n/.test(x.trim());
  const bullet = (x: string) => x.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => (/^[-*•·]/.test(l) ? l.replace(/^[*•·]/, "-") : `- ${l}`)).join("\n");
  const head = named(parts[0]) ? "" : bullet(parts.shift() ?? "");
  const todo = m.todo.trim() ? `\n\n맡은 일\n${bullet(m.todo)}` : "";
  return recordOf(`${dayLabel(m.day)} 회의록\n참석: ${who.join(", ")}\n\n정한 것\n${head}${todo}\n\n${parts.join("\n\n")}`, me);
}

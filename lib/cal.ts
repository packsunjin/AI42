import "server-only";
import { randomBytes } from "node:crypto";
import { all, db, get } from "./db";
import { today } from "./notify";

/*
 * 폰 달력에 넣기: 사람마다 비밀 주소(/api/cal/<token>.ics)를 주고, 달력 앱이 그 주소에서 일정을 받아 간다 (iCalendar, RFC 5545).
 * 들어가는 것: 내 모둠 문서의 내는 날, 내가 맡은 안 끝난 할 일의 마감, 정한 모임(lib/meet.ts). 서버가 잠들어 있어도 알림은 폰 달력이 띄운다.
 */
const fresh = () => randomBytes(24).toString("base64url");

/** 내 달력 주소의 열쇠. 없으면 만든다 */
export function calToken(userId: number): string {
  const t = get<{ cal_token: string | null }>("SELECT cal_token FROM users WHERE id = ?", userId)?.cal_token;
  if (t) return t;
  const n = fresh();
  db.prepare("UPDATE users SET cal_token = ? WHERE id = ?").run(n, userId);
  return n;
}

/** 주소 바꾸기: 예전 주소로는 더 못 받는다 */
export const renewCalToken = (userId: number) => db.prepare("UPDATE users SET cal_token = ? WHERE id = ?").run(fresh(), userId);

// 글 속 \ ; , 줄바꿈은 앞에 \ 를 붙인다
const esc = (s: string) => s.replace(/[\\;,]/g, (c) => "\\" + c).replace(/\r?\n/g, "\\n");
// 한 줄은 75바이트까지. 넘으면 다음 줄을 빈칸으로 시작해 잇는다 (한글이 중간에 잘리지 않게 글자 단위로)
function fold(line: string) {
  const out: string[] = [];
  let cur = "", bytes = 0;
  for (const ch of line) {
    const n = Buffer.byteLength(ch);
    if (bytes + n > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = "";
      bytes = 0;
    }
    cur += ch;
    bytes += n;
  }
  out.push(cur);
  return out.join("\r\n ");
}
const day = (d: string) => d.replaceAll("-", "");
const next = (d: string) => new Date(Date.parse(d) + 86400000).toISOString().slice(0, 10);

// 모임처럼 시간이 있는 일정은 from, to (한국 시간 몇 시)
type Item = { uid: string; day: string; title: string; note: string; url: string; from?: number; to?: number };
// 한국 시간 그날 h시 → "20261228T050000Z"
const utc = (d: string, h: number) => new Date(Date.parse(`${d}T00:00:00+09:00`) + h * 3600000).toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");

/** 열쇠로 그 사람의 달력을 만든다. 열쇠가 틀리면 null */
export function calendar(token: string, origin: string): string | null {
  const user = get<{ id: number }>("SELECT id FROM users WHERE cal_token = ?", token);
  if (!user) return null;
  const from = new Date(Date.parse(today()) - 30 * 86400000).toISOString().slice(0, 10); // 지난 한 달 것까지
  const docs = all<{ id: number; title: string; due: string; team: string }>(
    `SELECT d.id, d.title, d.due, t.name team FROM docs d JOIN teams t ON t.id = d.team_id
     JOIN team_members m ON m.team_id = d.team_id AND m.user_id = ? AND m.team_id NOT IN (SELECT id FROM teams WHERE archived_at IS NOT NULL) WHERE d.deleted_at IS NULL AND d.due >= ? ORDER BY d.due, d.id`,
    user.id,
    from,
  );
  const tasks = all<{ id: number; title: string; due: string; team_id: number; team: string }>(
    `SELECT k.id, k.title, k.due, k.team_id, t.name team FROM tasks k JOIN teams t ON t.id = k.team_id
     JOIN team_members m ON m.team_id = k.team_id AND m.user_id = ?1 AND m.team_id NOT IN (SELECT id FROM teams WHERE archived_at IS NOT NULL) WHERE k.assignee_id = ?1 AND k.done = 0 AND k.due >= ?2 ORDER BY k.due, k.id`,
    user.id,
    from,
  );
  const meets = all<{ id: number; day: string; from_h: number; to_h: number; place: string; team_id: number; team: string }>(
    `SELECT e.id, e.day, e.from_h, e.to_h, e.place, e.team_id, t.name team FROM meets e JOIN teams t ON t.id = e.team_id
     JOIN team_members m ON m.team_id = e.team_id AND m.user_id = ? AND m.role != 'teacher' AND m.team_id NOT IN (SELECT id FROM teams WHERE archived_at IS NOT NULL) WHERE e.day >= ? ORDER BY e.day, e.from_h`,
    user.id,
    from,
  );
  const items: Item[] = [
    ...docs.map((d) => ({ uid: `doc-${d.id}`, day: d.due, title: `내는 날: ${d.title}`, note: `${d.team} 모둠 문서`, url: `${origin}/docs/${d.id}` })),
    ...tasks.map((k) => ({ uid: `task-${k.id}`, day: k.due, title: `할 일 마감: ${k.title}`, note: `${k.team} 모둠, 내가 맡은 일`, url: `${origin}/teams/${k.team_id}#tasks` })),
    ...meets.map((e) => ({
      uid: `meet-${e.id}`,
      day: e.day,
      from: e.from_h,
      to: e.to_h,
      title: `${e.team} 모임` + (e.place ? ` (${e.place})` : ""),
      note: `${e.team} 모둠이 모여요`,
      url: `${origin}/teams/${e.team_id}/meet`,
    })),
  ];
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//geuljari//ko",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:글자리",
    `X-WR-CALDESC:${esc("모둠 문서 내는 날, 내가 맡은 할 일 마감, 정한 모임")}`,
    "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
    "X-PUBLISHED-TTL:PT1H",
    ...items.flatMap((i) => [
      "BEGIN:VEVENT",
      `UID:${i.uid}@geuljari`,
      `DTSTAMP:${stamp}`,
      ...(i.from === undefined
        ? [`DTSTART;VALUE=DATE:${day(i.day)}`, `DTEND;VALUE=DATE:${day(next(i.day))}`, "TRANSP:TRANSPARENT"]
        : [`DTSTART:${utc(i.day, i.from)}`, `DTEND:${utc(i.day, i.to!)}`, "TRANSP:OPAQUE"]),
      `SUMMARY:${esc(i.title)}`,
      `DESCRIPTION:${esc(`${i.note}\n${i.url}`)}`,
      `URL:${i.url}`,
      // 하루 종일 일정은 전날 오전 9시, 모임은 한 시간 전에 알림 (달력 앱 설정에 따라 안 뜰 수도 있다)
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${esc(i.from === undefined ? `내일 ${i.title}` : `한 시간 뒤 ${i.title}`)}`,
      i.from === undefined ? "TRIGGER:-PT15H" : "TRIGGER:-PT1H",
      "END:VALARM",
      "END:VEVENT",
    ]),
    "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}

import "server-only";
import { all, db, get } from "./db";
import { publish } from "./events";
import { kstHour as nowHour, today } from "./notify";

/*
 * 모일 시간 정하기: 모둠원마다 앞으로 7일 중 되는 때(한 시간 칸)를 누르면, 다 같이 되는 때를 찾아 준다.
 * 정한 모임은 채팅·알림으로 알리고 폰 달력(lib/cal.ts)에도 들어간다. 시간은 모두 한국 시간.
 */
export const HOURS = Array.from({ length: 15 }, (_, i) => i + 8); // 오전 8시 ~ 오후 10시에 시작하는 칸
export const DAYS = 7;

const pad = (n: number) => String(n).padStart(2, "0");
export const slotKey = (day: string, h: number) => `${day}T${pad(h)}`;
const plus = (day: string, n: number) => new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10);

/** 오늘부터 7일 */
export const meetDays = (from = today()) => Array.from({ length: DAYS }, (_, i) => plus(from, i));

export type Run = { day: string; from: number; to: number; ids: number[] }; // to: 끝나는 시 (그 시는 안 들어감)
export type Meet = { id: number; day: string; from: number; to: number; place: string; who: string }; // who: 정한 사람
export type MeetView = {
  days: string[];
  hours: number[];
  now: string; // 이 칸 전까지는 지난 때
  people: { id: number; name: string }[];
  free: Record<string, number[]>; // 칸 → 되는 사람
  best: Run[];
  meets: Meet[];
};

const students = (teamId: number) =>
  all<{ id: number; name: string }>(
    "SELECT u.id, u.name FROM team_members m JOIN users u ON u.id = m.user_id WHERE m.team_id = ? AND m.role != 'teacher' ORDER BY m.joined_at, u.id",
    teamId,
  );

const MEET = `SELECT m.id, m.day, m.from_h "from", m.to_h "to", m.place, u.name who FROM meets m JOIN users u ON u.id = m.created_by`;

/** 아직 안 끝난 모임 */
export function upcomingMeets(teamId: number) {
  const t = today(), h = nowHour();
  return all<Meet>(`${MEET} WHERE m.team_id = ? AND m.day >= ? ORDER BY m.day, m.from_h, m.id`, teamId, t).filter((m) => m.day > t || m.to > h);
}

/**
 * 다 같이 되는 때. 가장 많이 되는 사람 수(와 한 명 적은 수)로, 같은 사람들이 이어서 되는 칸을 묶는다.
 * 많이 되는 것, 긴 것, 이른 것 순으로 셋까지
 */
export function bestRuns(free: Map<string, Set<number>>, people: number, days: string[], now: string): Run[] {
  const open = (k: string) => k >= now;
  let max = 0;
  for (const [k, s] of free) if (open(k)) max = Math.max(max, s.size);
  const least = Math.min(2, people);
  if (!max || max < least) return [];
  const runs = new Map<string, Run>();
  for (const need of [max, max - 1]) {
    if (need < least || need < 1) break;
    for (const d of days) {
      let cur: Run | null = null;
      for (const h of [...HOURS, -1]) {
        const s = h < 0 ? undefined : free.get(slotKey(d, h));
        const ok = !!s && open(slotKey(d, h));
        const both = cur && ok ? cur.ids.filter((id) => s!.has(id)) : [];
        if (cur && both.length >= need) {
          cur.to = h + 1;
          cur.ids = both;
          continue;
        }
        if (cur) {
          const k = `${cur.day}${cur.from}-${cur.to}`;
          if ((runs.get(k)?.ids.length ?? 0) < cur.ids.length) runs.set(k, cur);
          cur = null;
        }
        if (ok && s!.size >= need) cur = { day: d, from: h, to: h + 1, ids: [...s!] };
      }
    }
  }
  return [...runs.values()]
    .sort((a, b) => b.ids.length - a.ids.length || b.to - b.from - (a.to - a.from) || (a.day + pad(a.from) < b.day + pad(b.from) ? -1 : 1))
    .slice(0, 3);
}

export function meetView(teamId: number): MeetView {
  const days = meetDays();
  const people = students(teamId);
  const ids = new Set(people.map((p) => p.id));
  const free = new Map<string, Set<number>>();
  for (const r of all<{ user_id: number; slot: string }>("SELECT user_id, slot FROM meet_free WHERE team_id = ? AND slot >= ?", teamId, days[0])) {
    if (!ids.has(r.user_id)) continue; // 나간 사람
    if (!free.has(r.slot)) free.set(r.slot, new Set());
    free.get(r.slot)!.add(r.user_id);
  }
  const now = slotKey(days[0], nowHour() + 1); // 지금 시간 칸은 이미 시작했다
  return {
    days,
    hours: HOURS,
    now,
    people,
    free: Object.fromEntries([...free].map(([k, s]) => [k, [...s]])),
    best: bestRuns(free, people.length, days, now),
    meets: upcomingMeets(teamId),
  };
}

const SLOT = /^(\d{4}-\d\d-\d\d)T(\d\d)$/;

/** 내가 되는 때를 통째로 바꾼다 (앞으로 7일 것만) */
export function setFree(teamId: number, userId: number, slots: string[]) {
  const days = meetDays();
  const keep = [...new Set(slots)].filter((s) => {
    const m = SLOT.exec(s);
    return m && days.includes(m[1]) && HOURS.includes(Number(m[2]));
  });
  db.exec("BEGIN");
  try {
    db.prepare("DELETE FROM meet_free WHERE team_id = ? AND user_id = ?").run(teamId, userId); // 지난 것도 같이 치운다
    const put = db.prepare("INSERT INTO meet_free (team_id, user_id, slot) VALUES (?, ?, ?)");
    for (const s of keep) put.run(teamId, userId, s);
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  publish(teamId, { type: "meet", by: userId });
}

/** 모임을 정한다. 잘못 넣으면 에러 문장 */
export function addMeet(teamId: number, userId: number, day: string, from: number, to: number, place: string): Meet | string {
  if (!/^\d{4}-\d\d-\d\d$/.test(day) || day < today() || day > plus(today(), 60)) return "오늘부터 두 달 안의 날을 골라 주세요.";
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to > 24 || from >= to) return "끝나는 시간이 시작보다 늦어야 해요.";
  if (day === today() && from <= nowHour()) return "벌써 지난 시간이에요.";
  if (place.length > 40) return "장소는 40자까지 적어 주세요.";
  if ((get<{ n: number }>("SELECT COUNT(*) n FROM meets WHERE team_id = ? AND day >= ?", teamId, today())?.n ?? 0) >= 10) return "정한 모임이 너무 많아요. 지난 것이나 안 할 것을 먼저 지워 주세요.";
  const { lastInsertRowid } = db.prepare("INSERT INTO meets (team_id, day, from_h, to_h, place, created_by) VALUES (?, ?, ?, ?, ?, ?)").run(teamId, day, from, to, place, userId);
  publish(teamId, { type: "meet", by: userId, set: true });
  return upcomingMeets(teamId).find((m) => m.id === Number(lastInsertRowid))!;
}

/** 모임 지우기. 지운 모임을 돌려준다 */
export function dropMeet(teamId: number, userId: number, id: number): Meet | null {
  const m = get<Meet>(`${MEET} WHERE m.id = ? AND m.team_id = ?`, id, teamId);
  if (!m) return null;
  db.prepare("DELETE FROM meets WHERE id = ? AND team_id = ?").run(id, teamId);
  publish(teamId, { type: "meet", by: userId, set: true });
  return m;
}

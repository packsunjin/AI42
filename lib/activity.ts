import "server-only";
import { all, db, get } from "./db";
import { AREAS, type Activity, type Area } from "./activityText";

/* 창체 기록: 자율·자치, 동아리, 진로활동 (activities 표) */

const MAX = 500; // 한 사람이 적을 수 있는 활동 수

export function listActivities(userId: number): Activity[] {
  return all<Activity>("SELECT id, day, area, what, role, learned FROM activities WHERE user_id = ? ORDER BY day DESC, id DESC", userId);
}

/** 새로 적거나 고친다. 고친 활동의 id, 안 되면 0 */
export function saveActivity(userId: number, x: Record<string, unknown>): number {
  const s = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
  const what = s(x.what, 600);
  if (!what) return 0;
  const area: Area = AREAS.includes(x.area as Area) ? (x.area as Area) : "자율";
  const d = s(x.day, 10);
  const day = /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : new Date().toISOString().slice(0, 10);
  const v = [day, area, what, s(x.role, 200), s(x.learned, 400)] as const;
  const id = Number(x.id) || 0;
  if (id) {
    const r = db.prepare("UPDATE activities SET day = ?, area = ?, what = ?, role = ?, learned = ?, updated_at = datetime('now') WHERE id = ? AND user_id = ?").run(...v, id, userId);
    return r.changes ? id : 0;
  }
  if (get<{ n: number }>("SELECT COUNT(*) n FROM activities WHERE user_id = ?", userId)!.n >= MAX) return 0;
  const r = db.prepare("INSERT INTO activities (user_id, day, area, what, role, learned) VALUES (?, ?, ?, ?, ?, ?)").run(userId, ...v);
  return Number(r.lastInsertRowid);
}

export function deleteActivity(userId: number, id: number): boolean {
  return db.prepare("DELETE FROM activities WHERE id = ? AND user_id = ?").run(id, userId).changes > 0;
}

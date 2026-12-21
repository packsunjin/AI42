import "server-only";
import { randomBytes } from "node:crypto";
import { db, get, logActivity } from "./db";
import { PASS } from "./plan";
import { publish } from "./events";

export type Order = { id: string; team_id: number; user_id: number; amount: number; status: string; ref_team_id?: number | null };

export const REF_DAYS = 30;

export function createOrder(teamId: number, userId: number, refTeamId: number | null = null): Order {
  const id = `modum-${teamId}-${randomBytes(9).toString("hex")}`; // 토스 규칙: 6~64자, 영문·숫자·-_
  db.prepare("INSERT INTO orders (id, team_id, user_id, amount, ref_team_id) VALUES (?, ?, ?, ?, ?)").run(
    id, teamId, userId, PASS.price, refTeamId,
  );
  return { id, team_id: teamId, user_id: userId, amount: PASS.price, status: "pending", ref_team_id: refTeamId };
}

/** 추천 코드 → 추천한 모둠 id. 내 모둠이거나, 이미 추천을 받은 모둠이면 null 과 이유 */
export function refTeam(teamId: number, code: string): { id: number } | { error: string } | null {
  const c = code.trim().toUpperCase();
  if (!c) return null;
  const t = get<{ id: number }>("SELECT id FROM teams WHERE ref_code = ?", c);
  if (!t) return { error: "추천 코드를 찾을 수 없어요." };
  if (t.id === teamId) return { error: "우리 모둠의 추천 코드는 쓸 수 없어요." };
  if (get("SELECT 1 FROM teams WHERE id = ? AND referred_by IS NOT NULL", teamId)) return { error: "이 모둠은 이미 추천 혜택을 받았어요." };
  return t;
}

function extend(teamId: number, days: number) {
  const cur = get<{ expires_at: string }>("SELECT expires_at FROM passes WHERE team_id = ?", teamId);
  const base = cur && cur.expires_at > new Date().toISOString() ? new Date(cur.expires_at) : new Date();
  const expires = new Date(base.getTime() + days * 86400_000).toISOString();
  db.prepare(
    "INSERT INTO passes (team_id, expires_at) VALUES (?, ?) ON CONFLICT(team_id) DO UPDATE SET expires_at = excluded.expires_at",
  ).run(teamId, expires);
}

export const getOrder = (id: string) => get<Order>("SELECT * FROM orders WHERE id = ?", id);

/** 결제가 승인되면: 주문을 paid 로 바꾸고 모둠 패스를 늘린다 (남은 기간에 이어서). 한 번만 적용된다. */
export function markPaid(order: Order, paymentKey: string, method: string) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const res = db
      .prepare("UPDATE orders SET status = 'paid', payment_key = ?, method = ?, paid_at = datetime('now') WHERE id = ? AND status != 'paid'")
      .run(paymentKey, method, order.id);
    let refTo: number | null = null;
    if (res.changes > 0) {
      extend(order.team_id, PASS.days);
      logActivity(order.team_id, order.user_id, "pass.buy", PASS.name);
      // 추천: 처음 한 번만, 두 모둠 다 REF_DAYS일 더
      const ref = get<{ ref_team_id: number | null }>("SELECT ref_team_id FROM orders WHERE id = ?", order.id)?.ref_team_id;
      const fresh = ref && db.prepare("UPDATE teams SET referred_by = ? WHERE id = ? AND referred_by IS NULL").run(ref, order.team_id).changes > 0;
      if (ref && fresh) {
        extend(order.team_id, REF_DAYS);
        extend(ref, REF_DAYS);
        logActivity(order.team_id, order.user_id, "pass.ref", String(REF_DAYS));
        const owner = get<{ owner_id: number }>("SELECT owner_id FROM teams WHERE id = ?", ref)!.owner_id;
        logActivity(ref, owner, "pass.ref", String(REF_DAYS));
        refTo = ref;
      }
    }
    db.exec("COMMIT");
    if (res.changes > 0) publish(order.team_id, { type: "members" }); // 팀원 화면 새로고침
    if (refTo) publish(refTo, { type: "members" });
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

export function markFailed(id: string) {
  db.prepare("UPDATE orders SET status = 'failed' WHERE id = ? AND status = 'pending'").run(id);
}

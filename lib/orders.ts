import "server-only";
import { randomBytes } from "node:crypto";
import { db, get, logActivity } from "./db";
import { PASS } from "./plan";
import { publish } from "./events";

export type Order = { id: string; team_id: number; user_id: number; amount: number; status: string };

export function createOrder(teamId: number, userId: number): Order {
  const id = `modum-${teamId}-${randomBytes(9).toString("hex")}`; // 토스 규칙: 6~64자, 영문·숫자·-_
  db.prepare("INSERT INTO orders (id, team_id, user_id, amount) VALUES (?, ?, ?, ?)").run(id, teamId, userId, PASS.price);
  return { id, team_id: teamId, user_id: userId, amount: PASS.price, status: "pending" };
}

export const getOrder = (id: string) => get<Order>("SELECT * FROM orders WHERE id = ?", id);

/** 결제가 승인되면: 주문을 paid 로 바꾸고 모둠 패스를 늘린다 (남은 기간에 이어서). 한 번만 적용된다. */
export function markPaid(order: Order, paymentKey: string, method: string) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const res = db
      .prepare("UPDATE orders SET status = 'paid', payment_key = ?, method = ?, paid_at = datetime('now') WHERE id = ? AND status != 'paid'")
      .run(paymentKey, method, order.id);
    if (res.changes > 0) {
      const cur = get<{ expires_at: string }>("SELECT expires_at FROM passes WHERE team_id = ?", order.team_id);
      const base = cur && cur.expires_at > new Date().toISOString() ? new Date(cur.expires_at) : new Date();
      const expires = new Date(base.getTime() + PASS.days * 86400_000).toISOString();
      db.prepare(
        "INSERT INTO passes (team_id, expires_at) VALUES (?, ?) ON CONFLICT(team_id) DO UPDATE SET expires_at = excluded.expires_at",
      ).run(order.team_id, expires);
      logActivity(order.team_id, order.user_id, "pass.buy", PASS.name);
    }
    db.exec("COMMIT");
    if (res.changes > 0) publish(order.team_id, { type: "members" }); // 팀원 화면 새로고침
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

export function markFailed(id: string) {
  db.prepare("UPDATE orders SET status = 'failed' WHERE id = ? AND status = 'pending'").run(id);
}

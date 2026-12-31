import "server-only";
import { randomBytes } from "node:crypto";
import { db, get, logActivity } from "./db";
import { PASS } from "./plan";
import { publish } from "./events";
import { all } from "./db";
import { saveNow } from "./cloud";
import { notify } from "./notify";
import { cancelPayment, confirmPayment, lookup, type Result } from "./toss";

export type Order = { id: string; team_id: number; user_id: number; amount: number; status: string; ref_team_id?: number | null;
  payment_key: string | null; method: string | null; created_at: string; paid_at: string | null; used_at: string | null; refunded: number; refunded_at: string | null; receipt: string };

export const REF_DAYS = 30;

export function createOrder(teamId: number, userId: number, refTeamId: number | null = null): Order {
  const id = `modum-${teamId}-${randomBytes(9).toString("hex")}`; // 토스 규칙: 6~64자, 영문·숫자·-_
  db.prepare("INSERT INTO orders (id, team_id, user_id, amount, ref_team_id) VALUES (?, ?, ?, ?, ?)").run(
    id, teamId, userId, PASS.price, refTeamId,
  );
  return getOrder(id)!;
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
export function markPaid(order: Order, paymentKey: string, method: string, receipt = "") {
  db.exec("BEGIN IMMEDIATE");
  try {
    const res = db
      .prepare("UPDATE orders SET status = 'paid', payment_key = ?, method = ?, receipt = ?, paid_at = datetime('now') WHERE id = ? AND status NOT IN ('paid', 'refunded')")
      .run(paymentKey, method, receipt, order.id);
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
    if (refTo) {
      publish(refTo, { type: "members" });
      // 활동 기록 대신 알림으로: 추천 코드를 준 모둠 팀장에게
      const owner = get<{ owner_id: number }>("SELECT owner_id FROM teams WHERE id = ?", refTo)?.owner_id;
      if (owner) notify([owner], refTo, "pass", `추천 코드로 다른 모둠이 패스를 사서 이 모둠 패스가 ${REF_DAYS}일 늘었어요.`, `/teams/${refTo}/pass`);
    }
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

export function markFailed(id: string) {
  db.prepare("UPDATE orders SET status = 'failed' WHERE id = ? AND status = 'pending'").run(id);
}

/** 결제사 답대로 주문을 마무리한다. 모르겠으면 pending 으로 두고 나중에 다시 묻는다 */
async function apply(order: Order, r: Result): Promise<Result> {
  if (r.state === "paid") markPaid(order, r.paymentKey, r.method, r.receipt);
  else if (r.state === "no") markFailed(order.id);
  else if (r.state === "canceled" && order.status === "paid") takeBack(order, order.amount - r.left); // 결제사 화면에서 직접 취소한 것
  else return r;
  await saveNow();
  return r;
}

export async function confirmOrder(order: Order, paymentKey: string) {
  // 승인을 부르기 전에 적어 둔다: 도중에 서버가 꺼져도 나중에 확인할 수 있게
  db.prepare("UPDATE orders SET payment_key = ? WHERE id = ? AND status = 'pending'").run(paymentKey, order.id);
  await saveNow();
  return apply(order, await confirmPayment(paymentKey, order.id, order.amount));
}

/** 결제사에 물어서 맞춘다 (웹훅, 결과를 못 받은 주문) */
export async function syncOrder(id: string) {
  const order = getOrder(id);
  if (!order) return;
  const r = await lookup(order.id, order.amount);
  if (r.state === "no" && order.status !== "pending") return;
  return apply(order, r);
}

/** 승인을 불렀는데 끝을 못 본 주문들을 다시 확인한다 */
export async function syncPending(teamId: number) {
  const list = all<{ id: string }>(
    "SELECT id FROM orders WHERE team_id = ? AND status = 'pending' AND payment_key IS NOT NULL AND created_at > datetime('now', '-3 days') LIMIT 3",
    teamId,
  );
  for (const o of list) await syncOrder(o.id);
}

export const teamOrders = (teamId: number) =>
  all<Order & { buyer: string }>(
    `SELECT o.*, u.name AS buyer FROM orders o JOIN users u ON u.id = o.user_id
     WHERE o.team_id = ? AND (o.status IN ('paid', 'refunded') OR (o.status = 'pending' AND o.payment_key IS NOT NULL))
     ORDER BY o.created_at DESC, o.rowid DESC`,
    teamId,
  );

const DAY = 86400_000;
const time = (sql: string) => new Date(sql.replace(" ", "T") + "Z").getTime();

/** 지금 환불하면 얼마인지. 7일 안이고 패스 기능을 안 썼으면 전액, 아니면 남은 날짜만큼 (환불 규정과 같다) */
export function refundQuote(order: Order): { amount: number; full: boolean } | null {
  if (order.status !== "paid" || !order.payment_key) return null;
  // 여러 번 샀으면 마지막에 산 것부터
  const last = get<{ id: string }>("SELECT id FROM orders WHERE team_id = ? AND status = 'paid' ORDER BY paid_at DESC, rowid DESC LIMIT 1", order.team_id);
  if (last?.id !== order.id) return null;
  if (!order.used_at && Date.now() - time(order.paid_at!) < 7 * DAY) return { amount: order.amount, full: true };
  const end = get<{ expires_at: string }>("SELECT expires_at FROM passes WHERE team_id = ?", order.team_id)?.expires_at;
  const left = Math.min(PASS.days, Math.floor((new Date(end ?? 0).getTime() - Date.now()) / DAY));
  const amount = Math.floor((order.amount * left) / PASS.days / 10) * 10;
  return amount > 0 ? { amount, full: false } : null;
}

/** 환불된 만큼 패스 기간을 거둔다. 한 번만 적용된다 */
function takeBack(order: Order, amount: number) {
  const done = db.prepare("UPDATE orders SET status = 'refunded', refunded = ?, refunded_at = datetime('now') WHERE id = ? AND status = 'paid'").run(amount, order.id).changes;
  if (!done) return;
  const bonus = order.ref_team_id && get("SELECT 1 FROM teams WHERE id = ? AND referred_by = ?", order.team_id, order.ref_team_id) ? REF_DAYS : 0;
  const cur = get<{ expires_at: string }>("SELECT expires_at FROM passes WHERE team_id = ?", order.team_id);
  if (cur) {
    const end = Math.max(Date.now(), new Date(cur.expires_at).getTime() - (PASS.days + bonus) * DAY);
    db.prepare("UPDATE passes SET expires_at = ? WHERE team_id = ?").run(new Date(end).toISOString(), order.team_id);
  }
  logActivity(order.team_id, order.user_id, "pass.refund", PASS.name);
  publish(order.team_id, { type: "members" });
}

export async function refund(order: Order): Promise<string | null> {
  const q = refundQuote(order);
  if (!q) return "환불할 수 있는 결제가 아니에요.";
  const r = await cancelPayment(order.payment_key!, order.id, q.amount, "구매자 환불 신청");
  if (!r.ok) return r.message;
  takeBack(order, q.amount);
  await saveNow();
  return null;
}

/* ---------- 두 번 결제 막기, 확인 중인 결제 (round 14) ---------- */

/** 승인을 불렀는데 아직 답을 못 본 결제. 3일이 지나면 더는 막지 않는다 (syncPending 과 같은 기간) */
export const checking = (o: Order) => o.status === "pending" && !!o.payment_key && Date.now() - time(o.created_at) < 3 * DAY;

/** 모둠에서 확인 중인 결제가 있으면 true */
export const teamChecking = (teamId: number) =>
  !!get("SELECT 1 FROM orders WHERE team_id = ? AND status = 'pending' AND payment_key IS NOT NULL AND created_at > datetime('now', '-3 days')", teamId);

/** 하루 안에 이 모둠에서 이미 결제한 것 (친구와 겹쳐 사지 않게) */
export const recentPaid = (teamId: number) =>
  get<Order & { buyer: string }>(
    `SELECT o.*, u.name AS buyer FROM orders o JOIN users u ON u.id = o.user_id
     WHERE o.team_id = ? AND o.status = 'paid' AND o.paid_at > datetime('now', '-1 day') ORDER BY o.paid_at DESC, o.rowid DESC LIMIT 1`,
    teamId,
  );

/** 패스가 며칠 남았는지 (끝났으면 0 이하) */
export const daysLeft = (expiresAt: string) => Math.ceil((new Date(expiresAt).getTime() - Date.now()) / DAY);

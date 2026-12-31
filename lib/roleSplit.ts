import "server-only";
// 모둠 역할 나누기: 보고서 칸을 모둠원에게 고르게 나눠 제안한다. 한 학기 동안 모두 핵심 칸(결과, 해석)을 한 번은 맡게.
// 순위나 점수는 없다. 누가 아직 결과 칸을 안 맡아 봤는지만 알려 준다.
import { all, db, get } from "./db";
import { docText, type DocRow } from "./docs";
import { cellsOf } from "./sectionClaim";
import { claimsOf, setClaim } from "./sectionClaimDb";
import { notify } from "./notify";

/** 결과, 해석처럼 세특에서 가장 눈에 띄는 칸 */
export const isCore = (title: string) => /결과|해석|알아낸 것|핵심 내용/.test(title) && !/오차/.test(title);
/** 나누지 않는 칸 (AI 활용 내역은 앱이 채운다) */
const skip = (title: string) => /^AI 활용 내역/.test(title);

type Mem = { id: number; name: string };
export type Slot = { cell: string; core: boolean; userId: number | null; name: string | null; state: "wait" | "ok" | "no" | "had" | "plan" };
export type RoleView = {
  members: Mem[];
  slots: Slot[];
  offered: boolean;
  /** 이번 학기에 아직 핵심 칸을 안 맡아 본 사람 (이 문서 빼고) */
  never: string[];
};

const membersOf = (teamId: number) =>
  all<Mem>("SELECT u.id, u.name FROM team_members m JOIN users u ON u.id = m.user_id WHERE m.team_id = ? AND m.role != 'teacher' ORDER BY m.joined_at, u.id", teamId);

/** 같은 모둠의 다른 보고서에서 이번 학기(6달)에 맡은 칸 */
function pastOf(doc: DocRow) {
  const rows = all<{ user_id: number; cell: string }>(
    `SELECT c.user_id, c.cell FROM section_claims c JOIN docs d ON d.id = c.doc_id
     WHERE d.team_id = ? AND d.id != ? AND d.deleted_at IS NULL AND d.created_at >= datetime('now', '-6 months')`,
    doc.team_id,
    doc.id,
  );
  const m = new Map<number, { n: number; core: number }>();
  for (const r of rows) {
    const x = m.get(r.user_id) ?? { n: 0, core: 0 };
    x.n++;
    if (isCore(r.cell.replace(/ \(\d+\)$/, ""))) x.core++;
    m.set(r.user_id, x);
  }
  return m;
}

type Offer = { cell: string; user_id: number; state: "wait" | "ok" | "no" };
const offersOf = (docId: number) => all<Offer>("SELECT cell, user_id, state FROM role_offers WHERE doc_id = ?", docId);

/** 고르게 나누기: 핵심 칸은 아직 핵심 칸을 덜 맡은 사람부터, 나머지는 이번에 적게 받은 사람부터 */
function split(cells: { key: string; core: boolean }[], members: Mem[], past: Map<number, { n: number; core: number }>, fixed: Map<string, number>, seed: number) {
  const ids = members.map((m) => m.id);
  const rot = ids.length ? seed % ids.length : 0;
  const order = new Map([...ids.slice(rot), ...ids.slice(0, rot)].map((id, i) => [id, i]));
  const n = new Map(ids.map((id) => [id, 0]));
  const core = new Map(ids.map((id) => [id, past.get(id)?.core ?? 0]));
  for (const [cell, id] of fixed) {
    if (!n.has(id)) continue;
    n.set(id, n.get(id)! + 1);
    if (cells.find((c) => c.key === cell)?.core) core.set(id, core.get(id)! + 1);
  }
  const out = new Map<string, number>();
  const pick = (key: (id: number) => number[]) =>
    [...ids].sort((a, b) => {
      const ka = key(a), kb = key(b);
      for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return ka[i] - kb[i];
      return order.get(a)! - order.get(b)!;
    })[0];
  const open = cells.filter((c) => !fixed.has(c.key));
  for (const c of open.filter((c) => c.core)) {
    const id = pick((x) => [core.get(x)!, n.get(x)!, past.get(x)?.n ?? 0]);
    if (id === undefined) break;
    out.set(c.key, id);
    n.set(id, n.get(id)! + 1);
    core.set(id, core.get(id)! + 1);
  }
  for (const c of open.filter((c) => !c.core)) {
    const id = pick((x) => [n.get(x)!, past.get(x)?.n ?? 0]);
    if (id === undefined) break;
    out.set(c.key, id);
    n.set(id, n.get(id)! + 1);
  }
  return out;
}

export function roleView(doc: DocRow): RoleView {
  const members = membersOf(doc.team_id);
  const name = new Map(members.map((m) => [m.id, m.name]));
  const cells = cellsOf(docText(doc.id))
    .filter((c) => !skip(c.title))
    .map((c) => ({ key: c.key, core: isCore(c.title) }));
  const past = pastOf(doc);
  const claims = new Map(claimsOf(doc.id).map((c) => [c.cell, c.id]));
  const offers = new Map(offersOf(doc.id).map((o) => [o.cell, o]));
  const offered = [...offers.values()].some((o) => o.state === "wait");
  // 이미 맡은 칸은 그대로 두고 나머지를 나눈다
  const plan = split(cells, members, past, claims, doc.id);
  const slots: Slot[] = cells.map((c) => {
    const had = claims.get(c.key);
    if (had !== undefined) return { cell: c.key, core: c.core, userId: had, name: name.get(had) ?? "나간 모둠원", state: offers.get(c.key)?.state === "ok" ? "ok" : "had" };
    const o = offers.get(c.key);
    if (o && o.state !== "ok") return { cell: c.key, core: c.core, userId: o.user_id, name: name.get(o.user_id) ?? null, state: o.state };
    const id = plan.get(c.key) ?? null;
    return { cell: c.key, core: c.core, userId: id, name: id ? name.get(id)! : null, state: "plan" };
  });
  // 모두 아직이면 (학기 첫 보고서) 굳이 적지 않는다
  let never = members.filter((m) => !(past.get(m.id)?.core ?? 0)).map((m) => m.name);
  if (never.length === members.length) never = [];
  return { members, slots, offered, never };
}

/** 제안 올리기: plan 대로 맡을 사람을 정하고 받는 사람에게 알린다. 이미 맡은 칸은 건너뛴다 */
export function propose(doc: DocRow, byId: number, plan: { cell: string; userId: number }[]): string | null {
  const members = new Set(membersOf(doc.team_id).map((m) => m.id));
  const cells = new Set(cellsOf(docText(doc.id)).map((c) => c.key));
  const claimed = new Set(claimsOf(doc.id).map((c) => c.cell));
  const rows = plan.filter((p) => cells.has(p.cell) && members.has(p.userId) && !claimed.has(p.cell));
  if (!rows.length) return "나눌 칸이 없어요.";
  db.exec("BEGIN");
  try {
    db.prepare("DELETE FROM role_offers WHERE doc_id = ? AND state != 'ok'").run(doc.id);
    const ins = db.prepare("INSERT OR REPLACE INTO role_offers (doc_id, cell, user_id, by_id, state) VALUES (?, ?, ?, ?, 'wait')");
    for (const r of rows) ins.run(doc.id, r.cell.slice(0, 120), r.userId, byId);
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  // 제안한 사람 몫은 바로 맡는다
  for (const r of rows) if (r.userId === byId) answer(doc, byId, r.cell, true);
  const by = get<{ name: string }>("SELECT name FROM users WHERE id = ?", byId)?.name ?? "모둠원";
  const to = new Set(rows.map((r) => r.userId).filter((id) => id !== byId));
  for (const id of to) {
    const mine = rows.filter((r) => r.userId === id).map((r) => r.cell);
    notify([id], doc.team_id, "task", `${by}님이 "${doc.title}" 칸을 나눴어요: ${mine.join(", ")}`, `/docs/${doc.id}/roles`, `roles:${doc.id}:${Date.now()}`);
  }
  return null;
}

/** 받은 칸 맡기(ok) 또는 다른 칸 원하기(no). 맡으면 칸 맡기(section_claims)에도 넣는다 */
export function answer(doc: DocRow, userId: number, cell: string, ok: boolean): string | null {
  const o = get<Offer>("SELECT cell, user_id, state FROM role_offers WHERE doc_id = ? AND cell = ?", doc.id, cell);
  if (!o || o.user_id !== userId) return "나에게 온 칸이 아니에요.";
  if (ok) {
    const err = setClaim(doc.id, userId, cell, true, false);
    if (err) return err;
  }
  db.prepare("UPDATE role_offers SET state = ?, at = datetime('now') WHERE doc_id = ? AND cell = ?").run(ok ? "ok" : "no", doc.id, cell);
  return null;
}

import { NextResponse } from "next/server";
import { jsonError, teamContext } from "@/lib/api";
import { createOrder, refTeam } from "@/lib/orders";
import { PASS } from "@/lib/plan";
import { roleIn } from "@/lib/teams";
import { payProblem } from "@/lib/toss";
import { saveNow } from "@/lib/cloud";

/** 결제 전에 주문을 만든다. 금액은 서버가 정한다 (화면에서 바꿔도 소용없게). */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { teamId?: number; ref?: string };
  const ctx = await teamContext(String(body.teamId ?? ""));
  if ("error" in ctx) return ctx.error;
  if (roleIn(ctx.team.id, ctx.user.id) === "teacher") return jsonError(403, "선생님은 결제할 수 없어요.");
  const problem = payProblem();
  if (problem) return jsonError(503, problem);
  const ref = refTeam(ctx.team.id, String(body.ref ?? ""));
  if (ref && "error" in ref) return jsonError(400, ref.error);
  const order = createOrder(ctx.team.id, ctx.user.id, ref?.id ?? null);
  await saveNow();
  return NextResponse.json({
    orderId: order.id,
    amount: order.amount,
    orderName: `${PASS.name} - ${ctx.team.name}`.slice(0, 100),
    customerKey: `modum-user-${ctx.user.id}`,
    customerName: ctx.user.name,
  });
}

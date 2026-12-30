import { NextResponse } from "next/server";
import { jsonError, teamContext } from "@/lib/api";
import { createOrder, recentPaid, refTeam, teamChecking } from "@/lib/orders";
import { PASS } from "@/lib/plan";
import { roleIn } from "@/lib/teams";
import { payProblem } from "@/lib/toss";
import { saveNow } from "@/lib/cloud";

/** 결제 전에 주문을 만든다. 금액은 서버가 정한다 (화면에서 바꿔도 소용없게). */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { teamId?: number; ref?: string; again?: boolean };
  const ctx = await teamContext(String(body.teamId ?? ""));
  if ("error" in ctx) return ctx.error;
  if (roleIn(ctx.team.id, ctx.user.id) === "teacher") return jsonError(403, "선생님은 결제할 수 없어요.");
  const problem = payProblem();
  if (problem) return jsonError(503, problem);
  // 두 번 결제 막기: 확인 중인 결제가 있으면 막고, 하루 안에 산 게 있으면 한 번 더 묻는다
  if (teamChecking(ctx.team.id)) return jsonError(409, "앞에 한 결제를 확인하고 있어요. 다시 결제하지 마세요.");
  const recent = recentPaid(ctx.team.id);
  if (recent && !body.again)
    return NextResponse.json(
      { error: `${recent.user_id === ctx.user.id ? "이미" : `${recent.buyer}님이 이미`} 결제했어요. 한 번 더 사면 ${PASS.days}일 더 늘어나요. 그래도 살까요?`, again: true },
      { status: 409 },
    );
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

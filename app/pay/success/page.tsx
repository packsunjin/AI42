import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { confirmOrder, getOrder } from "@/lib/orders";

export const dynamic = "force-dynamic";

/** 토스 결제창이 끝나면 여기로 온다. 서버에서 금액을 맞춰 보고 승인한다. */
export default async function PaySuccess({
  searchParams,
}: {
  searchParams: Promise<{ paymentKey?: string; orderId?: string; amount?: string }>;
}) {
  const user = await requireUser();
  const { paymentKey = "", orderId = "", amount = "" } = await searchParams;
  const order = getOrder(orderId);

  let message = "";
  let waiting = false;
  let charged: boolean | null = false; // 청구됐는지: false 안 됨, true 됐다가 환불, null 모름
  let card = false; // 카드사가 거절: 다른 카드로 다시
  if (!order || order.user_id !== user.id) {
    message = "이 계정의 주문을 찾을 수 없어요. 결제한 계정으로 들어왔는지 확인해 주세요.";
    charged = null;
  } else if (order.status === "paid") redirect(`/teams/${order.team_id}?paid=1`);
  else if (order.status === "refunded") {
    message = "이미 환불한 결제예요.";
    charged = true;
  } else if (Number(amount) !== order.amount) message = "결제 금액이 주문과 달라요. 결제가 승인되지 않았어요.";
  else {
    const r = await confirmOrder(order, paymentKey);
    if (r.state === "paid") redirect(`/teams/${order.team_id}?paid=1`);
    if (r.state === "unknown") waiting = true;
    else {
      message = r.state === "no" ? r.message : "취소된 결제예요.";
      card = r.state === "no";
      if (r.state === "canceled") charged = true;
    }
  }

  if (waiting)
    return (
      <main className="ui-page is-narrow pay">
        <h1>결제를 확인하고 있어요</h1>
        <p>다시 결제하지 마세요.</p>
        <Link href={`/teams/${order!.team_id}/pass`} className="btn btn-primary">
          결제 상태 보기
        </Link>
      </main>
    );

  return (
    <main className="ui-page is-narrow pay">
      <h1>{card ? "카드 결제가 안 됐어요" : "결제가 끝나지 않았어요"}</h1>
      <p role="alert">{message}</p>
      {charged === false && <p className="ui-meta">청구되지 않았어요.{card && " 다른 카드로 다시 해 보세요."}</p>}
      {charged === true && <p className="ui-meta">결제 내역에서 환불 금액을 볼 수 있어요.</p>}
      {order && charged !== null ? (
        <Link href={`/teams/${order.team_id}/pass`} className={charged === false ? "btn btn-primary" : "btn"}>
          {charged === false ? "다시 결제하기" : "모둠 패스"}
        </Link>
      ) : (
        <Link href="/teams" className="btn">
          내 모둠
        </Link>
      )}
    </main>
  );
}

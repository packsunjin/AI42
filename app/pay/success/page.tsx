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
  if (!order || order.user_id !== user.id) message = "주문을 찾을 수 없어요.";
  else if (order.status === "paid") redirect(`/teams/${order.team_id}?paid=1`);
  else if (order.status === "refunded") message = "이미 환불한 결제예요.";
  else if (Number(amount) !== order.amount) message = "결제 금액이 주문과 달라요. 결제가 승인되지 않았어요.";
  else {
    const r = await confirmOrder(order, paymentKey);
    if (r.state === "paid") redirect(`/teams/${order.team_id}?paid=1`);
    if (r.state === "unknown") waiting = true;
    else message = r.state === "no" ? r.message : "취소된 결제예요.";
  }

  if (waiting)
    return (
      <main className="narrow">
        <h1>결제를 확인하고 있어요</h1>
        <p>결제사 답이 늦어지고 있어요. 다시 결제하지 마세요. 아래 화면에서 확인되면 모둠 패스가 저절로 켜져요.</p>
        <Link href={`/teams/${order!.team_id}/pass`} className="btn btn-primary">
          결제 상태 보기
        </Link>
      </main>
    );

  return (
    <main className="narrow">
      <h1>결제가 끝나지 않았어요</h1>
      <p role="alert">{message}</p>
      <p>승인되지 않은 결제는 청구되지 않아요. 다시 시도하거나, 계속 안 되면 문의해 주세요.</p>
      {order && (
        <Link href={`/teams/${order.team_id}/pass`} className="btn">
          모둠 패스 화면으로
        </Link>
      )}
    </main>
  );
}

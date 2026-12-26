"use client";

import { useActionState } from "react";
import { refundOrder } from "@/app/actions";

export default function RefundButton({ orderId, amount, full }: { orderId: string; amount: number; full: boolean }) {
  const [state, act, pending] = useActionState(refundOrder.bind(null, orderId), undefined);
  return (
    <form
      action={act}
      onSubmit={(e) => {
        const why = full ? "전액" : "남은 기간만큼";
        if (!confirm(`${amount.toLocaleString()}원을 환불할까요? (${why})\n이 결제로 받은 모둠 패스 기간이 바로 없어져요.`)) e.preventDefault();
      }}
    >
      <button type="submit" className="btn-sm btn-ghost" disabled={pending}>
        {pending ? "환불하는 중" : `${amount.toLocaleString()}원 환불`}
      </button>
      {state?.error && <p role="alert">{state.error}</p>}
    </form>
  );
}

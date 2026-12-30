"use client";

import { useActionState, useEffect } from "react";
import { toast } from "@/components/Toast";
import { refundOrder } from "@/app/actions";

export default function RefundButton({ orderId, amount, full }: { orderId: string; amount: number; full: boolean }) {
  const [state, act, pending] = useActionState(refundOrder.bind(null, orderId), undefined);
  // 환불되면 이 단추는 목록에서 사라지니, 안내는 화면 아래 한 줄로
  useEffect(() => {
    if (state?.message) toast(state.message);
  }, [state]);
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

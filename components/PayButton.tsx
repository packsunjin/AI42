"use client";

import { useState } from "react";

declare global {
  interface Window {
    TossPayments?: (clientKey: string) => {
      payment: (o: { customerKey: string }) => {
        requestPayment: (o: Record<string, unknown>) => Promise<void>;
      };
    };
  }
}

function loadToss(): Promise<void> {
  if (window.TossPayments) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://js.tosspayments.com/v2/standard";
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("결제창을 불러오지 못했어요. 인터넷 연결을 확인해 주세요."));
    document.head.appendChild(s);
  });
}

/** 토스페이먼츠 결제창을 연다. 주문은 서버에서 먼저 만든다. */
/** quiet: 이미 패스가 있을 때 (기간 늘리기만). 눈에 덜 띄게 */
export default function PayButton({ teamId, clientKey, label, refable = false, quiet = false }: { teamId: number; clientKey: string; label: string; refable?: boolean; quiet?: boolean }) {
  const [error, setError] = useState("");
  const [ref, setRef] = useState("");
  const [busy, setBusy] = useState(false);
  const [agree, setAgree] = useState(false);
  const [note, setNote] = useState("");

  async function pay() {
    setError("");
    setNote("");
    if (!agree) {
      setError("위 칸에 체크해 주세요.");
      document.getElementById(`pay-agree-${teamId}`)?.focus();
      return;
    }
    setBusy(true);
    try {
      const make = (again: boolean) =>
        fetch("/api/pay/order", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ teamId, ref, again }),
        });
      let res = await make(false);
      let order = await res.json().catch(() => ({}));
      // 하루 안에 모둠에서 이미 샀으면 한 번 더 묻는다 (두 번 결제 막기)
      if (res.status === 409 && order.again) {
        if (!confirm(order.error)) return;
        res = await make(true);
        order = await res.json().catch(() => ({}));
      }
      if (!res.ok) throw new Error(order.error ?? "주문을 만들지 못했어요.");
      await loadToss();
      const payment = window.TossPayments!(clientKey).payment({ customerKey: order.customerKey });
      await payment.requestPayment({
        method: "CARD",
        amount: { currency: "KRW", value: order.amount },
        orderId: order.orderId,
        orderName: order.orderName,
        customerName: order.customerName,
        successUrl: `${location.origin}/pay/success`,
        failUrl: `${location.origin}/pay/fail?team=${teamId}`,
      });
    } catch (e) {
      // 사용자가 결제창을 닫은 경우도 여기로 온다
      const msg = e instanceof Error ? e.message : "결제를 시작하지 못했어요.";
      const code = (e as { code?: string } | null)?.code ?? "";
      if (code === "USER_CANCEL" || code === "PAY_PROCESS_CANCELED" || /취소|cancel/i.test(msg)) setNote("결제를 취소했어요. 청구되지 않았어요.");
      else setError(msg);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {refable && (
        <p className="form" style={{ marginBottom: 10 }}>
          <label>
            추천 코드 (선택)
            <input value={ref} onChange={(e) => setRef(e.target.value)} placeholder="R로 시작하는 8자" maxLength={8} />
          </label>
        </p>
      )}
      <label className="pay-agree">
        <input type="checkbox" id={`pay-agree-${teamId}`} checked={agree} onChange={(e) => { setAgree(e.target.checked); if (e.target.checked) setError(""); }} />
        <span>
          <a href="/refund" target="_blank" rel="noreferrer">환불 규정</a>과 <a href="/terms" target="_blank" rel="noreferrer">이용약관</a>을 읽었어요. 만 19세 미만이면 보호자에게 허락을 받았어요.
        </span>
      </label>
      <button type="button" className={quiet ? "btn" : "btn btn-primary btn-lg"} onClick={pay} disabled={busy} aria-busy={busy}>
        {busy ? "결제창 여는 중…" : label}
      </button>
      {error && <p role="alert">{error}</p>}
      {note && <p role="status" className="ui-meta">{note}</p>}
    </>
  );
}

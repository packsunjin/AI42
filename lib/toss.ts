import "server-only";

/**
 * 토스페이먼츠 결제 승인.
 * 키는 환경변수로 바꾼다. 기본값은 토스 문서에 공개된 "테스트" 키라서 실제 돈은 나가지 않는다.
 * 실제 결제를 받으려면 토스페이먼츠 가맹 계약 후 받은 live 키를 넣는다.
 */
export const TOSS_CLIENT_KEY = process.env.TOSS_CLIENT_KEY || "test_ck_D5GePWvyJnrK0W0k6q8gLzN97Eoq";
const TOSS_SECRET_KEY = process.env.TOSS_SECRET_KEY || "test_sk_zXLkKEypNArWmo50nX3lmeaxYG5R";
const API = process.env.TOSS_API_BASE || "https://api.tosspayments.com";

export const isTestMode = () => TOSS_CLIENT_KEY.startsWith("test_");

export type Confirmed = { ok: true; method: string } | { ok: false; message: string };

export async function confirmPayment(paymentKey: string, orderId: string, amount: number): Promise<Confirmed> {
  try {
    const res = await fetch(`${API}/v1/payments/confirm`, {
      method: "POST",
      headers: {
        Authorization: "Basic " + Buffer.from(TOSS_SECRET_KEY + ":").toString("base64"),
        "Content-Type": "application/json",
        "Idempotency-Key": orderId, // 같은 주문을 두 번 승인하지 않게
      },
      body: JSON.stringify({ paymentKey, orderId, amount }),
      cache: "no-store",
    });
    const data = (await res.json().catch(() => ({}))) as {
      status?: string;
      totalAmount?: number;
      method?: string;
      message?: string;
      code?: string;
    };
    if (!res.ok) {
      // 이미 승인된 주문을 다시 승인하려 하면 이 코드가 온다 (새로고침 등)
      if (data.code === "ALREADY_PROCESSED_PAYMENT") return { ok: true, method: "" };
      return { ok: false, message: data.message ?? "결제를 승인하지 못했어요." };
    }
    if (data.status !== "DONE" || data.totalAmount !== amount)
      return { ok: false, message: "결제 금액이 주문과 달라요." };
    return { ok: true, method: data.method ?? "" };
  } catch {
    return { ok: false, message: "결제사에 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요." };
  }
}

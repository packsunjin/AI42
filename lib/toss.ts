import "server-only";
import { BUSINESS_READY } from "./business";
import { cloudOn } from "./cloud";

/**
 * 토스페이먼츠.
 * 키는 환경변수로 바꾼다. 기본값은 토스 문서에 공개된 "테스트" 키라서 실제 돈은 나가지 않는다.
 * 실제 결제를 받으려면 토스페이먼츠 가맹 계약 후 받은 live 키 두 개를 넣는다.
 */
export const TOSS_CLIENT_KEY = process.env.TOSS_CLIENT_KEY || "test_ck_D5GePWvyJnrK0W0k6q8gLzN97Eoq";
const TOSS_SECRET_KEY = process.env.TOSS_SECRET_KEY || "test_sk_zXLkKEypNArWmo50nX3lmeaxYG5R";
const API = process.env.TOSS_API_BASE || "https://api.tosspayments.com";

export const isTestMode = () => TOSS_CLIENT_KEY.startsWith("test_");

/** 진짜 돈을 받으면 안 되는 상태면 그 이유. 괜찮으면 null */
export function payProblem(): string | null {
  if (TOSS_CLIENT_KEY.startsWith("test_") !== TOSS_SECRET_KEY.startsWith("test_"))
    return "결제 설정이 잘못됐어요. 테스트 키와 실제 키가 섞여 있어요.";
  if (isTestMode()) return null;
  if (!cloudOn() && !process.env.DATA_DIR) return "결제 기록을 안전하게 저장할 곳이 없어서 결제를 막아 두었어요.";
  if (!BUSINESS_READY) return "판매자 정보를 등록하기 전이라 아직 결제할 수 없어요.";
  return null;
}

type Payment = {
  status?: string;
  orderId?: string;
  paymentKey?: string;
  totalAmount?: number;
  balanceAmount?: number;
  method?: string;
  receipt?: { url?: string } | null;
  message?: string;
  code?: string;
};

async function toss(method: "GET" | "POST", path: string, body?: object, idem?: string): Promise<{ ok: boolean; status: number; data: Payment }> {
  const res = await fetch(`${API}/v1/payments/${path}`, {
    method,
    headers: {
      Authorization: "Basic " + Buffer.from(TOSS_SECRET_KEY + ":").toString("base64"),
      "Content-Type": "application/json",
      ...(idem && { "Idempotency-Key": idem }), // 같은 요청이 두 번 가도 한 번만 처리된다
    },
    body: body && JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });
  return { ok: res.ok, status: res.status, data: (await res.json().catch(() => ({}))) as Payment };
}

/** paid: 승인됨. no: 확실히 안 됨. unknown: 결제사에 물어보지 못해 모름 (절대 실패로 치면 안 된다) */
export type Result =
  | { state: "paid"; paymentKey: string; method: string; receipt: string }
  | { state: "canceled"; left: number }
  | { state: "no"; message: string }
  | { state: "unknown" };

function read(p: Payment, amount: number): Result {
  if (p.status === "DONE")
    return p.totalAmount === amount
      ? { state: "paid", paymentKey: p.paymentKey ?? "", method: p.method ?? "", receipt: p.receipt?.url ?? "" }
      : { state: "no", message: "결제 금액이 주문과 달라요." };
  if (p.status === "CANCELED" || p.status === "PARTIAL_CANCELED") return { state: "canceled", left: p.balanceAmount ?? 0 };
  if (p.status === "ABORTED" || p.status === "EXPIRED") return { state: "no", message: "결제가 승인되지 않았어요." };
  return { state: "unknown" }; // READY, IN_PROGRESS 등
}

/** 주문이 결제사 쪽에서 실제로 어떻게 됐는지 물어본다 */
export async function lookup(orderId: string, amount: number): Promise<Result> {
  try {
    const r = await toss("GET", `orders/${encodeURIComponent(orderId)}`);
    if (r.ok) return read(r.data, amount);
    return r.data.code === "NOT_FOUND_PAYMENT" ? { state: "no", message: "결제 기록이 없어요." } : { state: "unknown" };
  } catch {
    return { state: "unknown" };
  }
}

export async function confirmPayment(paymentKey: string, orderId: string, amount: number): Promise<Result> {
  try {
    const r = await toss("POST", "confirm", { paymentKey, orderId, amount }, orderId);
    if (r.ok) return read({ paymentKey, ...r.data }, amount);
    if (r.status < 500 && r.data.code !== "ALREADY_PROCESSED_PAYMENT" && r.status !== 409 && r.status !== 429)
      return { state: "no", message: r.data.message ?? "결제를 승인하지 못했어요." };
  } catch {}
  // 답을 못 받았거나 이미 처리된 결제: 돈이 나갔을 수도 있으니 결제사에 다시 확인한다
  return lookup(orderId, amount);
}

export async function cancelPayment(paymentKey: string, orderId: string, amount: number, reason: string): Promise<{ ok: true } | { ok: false; message: string }> {
  try {
    const r = await toss("POST", `${encodeURIComponent(paymentKey)}/cancel`, { cancelReason: reason, cancelAmount: amount }, `refund-${orderId}`);
    if (r.ok || r.data.code === "ALREADY_CANCELED_PAYMENT") return { ok: true };
    return { ok: false, message: r.data.message ?? "환불하지 못했어요." };
  } catch {
    return { ok: false, message: "결제사에 연결하지 못했어요. 잠시 뒤 다시 눌러 주세요. 두 번 눌러도 한 번만 환불돼요." };
  }
}

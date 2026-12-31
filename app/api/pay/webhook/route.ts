import { NextResponse } from "next/server";
import { getOrder, syncOrder } from "@/lib/orders";

/**
 * 토스가 결제 상태가 바뀔 때마다 부른다 (토스 개발자센터 > 웹훅에 이 주소를 등록).
 * 누구나 부를 수 있는 주소라 내용은 믿지 않고, 주문 번호만 받아 토스에 직접 다시 물어본다.
 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { data?: { orderId?: string } };
  const id = String(body.data?.orderId ?? "");
  if (!id || !getOrder(id)) return NextResponse.json({ ok: true });
  const r = await syncOrder(id);
  // 확인하지 못했으면 500: 토스가 나중에 다시 불러 준다
  return NextResponse.json({ ok: r?.state !== "unknown" }, { status: r?.state === "unknown" ? 500 : 200 });
}

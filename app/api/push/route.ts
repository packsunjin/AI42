import { NextResponse } from "next/server";
import { currentSession, currentUser } from "@/lib/auth";
import { DEMO_READ_ONLY, jsonError } from "@/lib/api";
import { dropPush, hasPush, pushKey, pushTo, savePush } from "@/lib/push";

export const dynamic = "force-dynamic";

/** 서버 공개 열쇠와, 이 기기(endpoint)로 내 알림을 받고 있는지 */
export async function GET(req: Request) {
  const user = await currentUser();
  if (!user) return jsonError(401, "로그인이 풀렸어요. 다시 로그인해 주세요.");
  const endpoint = new URL(req.url).searchParams.get("endpoint");
  return NextResponse.json({ key: pushKey(), on: !!endpoint && hasPush(user.id, endpoint) });
}

/** { sub }: 이 기기로 알림 받기. 켜지자마자 시험 알림을 하나 보낸다 */
export async function POST(req: Request) {
  const user = await currentUser();
  const s = await currentSession();
  if (!user || !s) return jsonError(401, "로그인이 풀렸어요. 다시 로그인해 주세요.");
  if (user.demo) return jsonError(403, DEMO_READ_ONLY);
  if (s.shared) return jsonError(403, "같이 쓰는 컴퓨터에서는 폰 알림을 켤 수 없어요.");
  const d = await req.json().catch(() => null);
  if (!savePush(user.id, s.token, d?.sub)) return jsonError(400, "이 기기는 알림을 받을 수 없어요.");
  void pushTo(user.id, { title: "글자리", body: "이제 이 기기로 알림이 와요. 누가 나를 부르거나 선생님 피드백, 마감이 다가오면 알려 드려요.", url: "/notifications", tag: "push-on" });
  return NextResponse.json({ ok: true });
}

/** { endpoint }: 이 기기로 그만 받기 */
export async function DELETE(req: Request) {
  const user = await currentUser();
  if (!user) return jsonError(401, "로그인이 풀렸어요. 다시 로그인해 주세요.");
  const d = await req.json().catch(() => null);
  if (typeof d?.endpoint === "string") dropPush(user.id, d.endpoint);
  return NextResponse.json({ ok: true });
}

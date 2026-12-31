import { NextResponse } from "next/server";
import { currentUser, keepSession } from "@/lib/auth";
import { jsonError } from "@/lib/api";
import { dueJob, listNotices, markRead, unreadCount } from "@/lib/notify";

export const dynamic = "force-dynamic";

/** 안 읽은 알림 수와 최근 알림 몇 개 (위쪽 종 모양 버튼) */
export async function GET() {
  const user = await currentUser();
  if (!user) return jsonError(401, "로그인이 풀렸어요. 다시 로그인해 주세요.");
  await keepSession(); // 화면이 20초마다 부르는 곳이라 여기서 늘린다
  dueJob(); // 폰 알림을 켠 사람들의 마감 알림
  return NextResponse.json({ unread: unreadCount(user.id), items: listNotices(user.id, 8) });
}

/** { id } 하나 또는 { all: true } 전부 읽음 */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return jsonError(401, "로그인이 풀렸어요. 다시 로그인해 주세요.");
  const d = await req.json().catch(() => null);
  if (d?.all) markRead(user.id);
  else if (Number.isInteger(d?.id)) markRead(user.id, d.id);
  return NextResponse.json({ unread: unreadCount(user.id) });
}

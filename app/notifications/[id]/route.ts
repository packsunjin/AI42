import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { markRead } from "@/lib/notify";

/** 알림을 누르면 읽음으로 바꾸고 그 화면으로 보낸다 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return new NextResponse(null, { status: 307, headers: { Location: "/login" } });
  const link = markRead(user.id, Number((await params).id));
  return new NextResponse(null, { status: 307, headers: { Location: link && link.startsWith("/") && !link.startsWith("//") ? link : "/notifications" } });
}

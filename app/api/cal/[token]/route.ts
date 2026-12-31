import { calendar } from "@/lib/cal";

/** 폰 달력이 받아 가는 일정 (로그인 없이 비밀 주소로). 주소는 알림 화면에서 받는다 */
export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const token = (await params).token.replace(/\.ics$/, "");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? new URL(req.url).host;
  const proto = req.headers.get("x-forwarded-proto")?.split(",")[0] ?? new URL(req.url).protocol.replace(":", "");
  const ics = /^[\w-]{20,64}$/.test(token) ? calendar(token, `${proto}://${host}`) : null;
  if (!ics) return new Response("없는 달력 주소예요. 글자리 알림 화면에서 새 주소를 받아 주세요.\n", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="geuljari.ics"',
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}

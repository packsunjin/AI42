import { NextResponse, type NextRequest } from "next/server";

/*
 * 가입 없이 둘러보기 (lib/demo.ts): 둘러보기 로그인으로는 아무것도 바꿀 수 없다.
 * 토큰이 "demo_" 로 시작하면 (lib/auth.ts DEMO_PREFIX) GET 이 아닌 요청(서버 액션, API 쓰기)을 모두 막는다.
 * 가입, 로그인, 초대 화면을 열면 둘러보기를 끝내고 그 화면을 다시 연다.
 */
const DEMO_PREFIX = "demo_";
const LEAVE = /^\/(signup|login|j\/)/;
// 둘러보기에는 모둠이 하나뿐이고 수업도 없다: 모둠 목록, 수업 화면은 그 모둠으로 (/demo 가 넘겨준다)
const HOME = /^\/(teams\/?|classes(\/.*)?)$/;

// 실제 사이트 주소: 서버 안에서 본 주소는 localhost 라서, 앞에 있는 프록시가 넘겨준 주소를 먼저 쓴다
function to(req: NextRequest, path: string) {
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  const proto = req.headers.get("x-forwarded-proto")?.split(",")[0];
  return new URL(path, host ? `${proto ?? req.nextUrl.protocol.replace(":", "")}://${host}` : req.nextUrl.origin);
}

export function middleware(req: NextRequest) {
  if (!req.cookies.get("session")?.value.startsWith(DEMO_PREFIX)) return NextResponse.next();
  if (req.method !== "GET" && req.method !== "HEAD") {
    return NextResponse.json({ error: "둘러보기에서는 바꿀 수 없어요. 가입하면 우리 모둠을 만들 수 있어요." }, { status: 403 });
  }
  if (LEAVE.test(req.nextUrl.pathname)) {
    const res = NextResponse.redirect(to(req, req.nextUrl.pathname + req.nextUrl.search), 303);
    res.cookies.delete("session");
    return res;
  }
  if (HOME.test(req.nextUrl.pathname)) return NextResponse.redirect(to(req, "/demo"), 303);
  return NextResponse.next();
}

export const config = { matcher: ["/((?!_next/static|_next/image|ai/|intro/).*)"] };

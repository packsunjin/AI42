import { NextResponse, type NextRequest } from "next/server";

/*
 * 가입 없이 둘러보기 (lib/demo.ts): 둘러보기 로그인으로는 아무것도 바꿀 수 없다.
 * 토큰이 "demo_" 로 시작하면 (lib/auth.ts DEMO_PREFIX) GET 이 아닌 요청(서버 액션, API 쓰기)을 모두 막는다.
 * 가입, 로그인, 초대 화면을 열면 둘러보기를 끝내고 그 화면을 다시 연다.
 */
const DEMO_PREFIX = "demo_";
const LEAVE = /^\/(signup|login|j\/)/;

export function middleware(req: NextRequest) {
  if (!req.cookies.get("session")?.value.startsWith(DEMO_PREFIX)) return NextResponse.next();
  if (req.method !== "GET" && req.method !== "HEAD") {
    return NextResponse.json({ error: "둘러보기에서는 바꿀 수 없어요. 가입하면 우리 모둠을 만들 수 있어요." }, { status: 403 });
  }
  if (LEAVE.test(req.nextUrl.pathname)) {
    const res = new NextResponse(null, { status: 303, headers: { Location: req.nextUrl.pathname + req.nextUrl.search } });
    res.cookies.delete("session");
    return res;
  }
  return NextResponse.next();
}

export const config = { matcher: ["/((?!_next/static|_next/image|ai/|intro/).*)"] };

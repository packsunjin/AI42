import { NextResponse } from "next/server";
import { createDemoSession, currentUser, destroySession } from "@/lib/auth";
import { demoTeam, demoUserId } from "@/lib/demo";

export const dynamic = "force-dynamic";

// 상대 주소로 보낸다: 서버 안에서 본 req.url 은 localhost 라서 그대로 쓰면 실제 사이트에서 길을 잃는다
const go = (_req: Request, to: string) =>
  new NextResponse(null, { status: 303, headers: { Location: to, "X-Robots-Tag": "noindex, nofollow" } });

/** 가입 없이 둘러보기: 읽기만 하는 로그인을 주고 지어낸 모둠으로. ?out=1 이면 둘러보기를 끝내고 가입으로 */
export async function GET(req: Request) {
  if (new URL(req.url).searchParams.has("out")) {
    if ((await currentUser())?.demo) await destroySession();
    return go(req, "/signup");
  }
  const teamId = demoTeam(); // 서버가 켜진 뒤 처음이면 새로 만들면서 예전 둘러보기 로그인도 지운다
  const user = await currentUser();
  if (user && !user.demo) return go(req, "/teams"); // 진짜 로그인은 바꾸지 않는다
  if (!user) await createDemoSession(demoUserId());
  return go(req, `/teams/${teamId}`);
}

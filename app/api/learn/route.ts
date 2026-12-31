import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { DEMO_READ_ONLY, jsonError } from "@/lib/api";
import { learnState, setLearn } from "@/lib/learn";

export const dynamic = "force-dynamic";

/** 글자리 AI 학습에 보내는지 { on, asked } */
export async function GET() {
  const user = await currentUser();
  if (!user) return jsonError(401, "로그인이 풀렸어요. 다시 로그인해 주세요.");
  return NextResponse.json(learnState(user.id));
}

/** { on }: 켜기·끄기. 끄면 보낸 것을 바로 지운다 */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return jsonError(401, "로그인이 풀렸어요. 다시 로그인해 주세요.");
  if (user.demo) return jsonError(403, DEMO_READ_ONLY);
  const d = await req.json().catch(() => null);
  if (typeof d?.on !== "boolean") return jsonError(400, "on 이 필요해요.");
  setLearn(user.id, d.on);
  return NextResponse.json(learnState(user.id));
}

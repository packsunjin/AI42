import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { DEMO_READ_ONLY, jsonError } from "@/lib/api";
import { addSample } from "@/lib/learn";

export const dynamic = "force-dynamic";

/** 표본 하나 (lib/learnTypes.ts). 켠 사람만. 서버에서 한 번 더 가린다 */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return jsonError(401, "로그인이 풀렸어요. 다시 로그인해 주세요.");
  if (user.demo) return jsonError(403, DEMO_READ_ONLY);
  const r = addSample(user.id, await req.json().catch(() => null));
  if (r === "off") return jsonError(403, "꺼져 있어요.");
  if (r === "bad") return jsonError(400, "모양이 맞지 않아요.");
  if (r === "full") return jsonError(429, "오늘은 충분히 받았어요.");
  return NextResponse.json({ ok: true });
}

import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { currentUser } from "@/lib/auth";
import { fontParts } from "@/lib/fontPart";
import { tooMany } from "@/lib/limit";

/** PDF 에 넣을 글꼴: { batang?, gothic?, bold?: 쓴 글자들 } → 그 글자만 든 글꼴 */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return jsonError(401, "로그인이 풀렸어요. 다시 로그인해 주세요.");
  if (tooMany(`font:${user.id}`, 60, 10)) return jsonError(429, "PDF를 너무 자주 만들었어요. 잠깐 뒤에 다시 해 주세요.");
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const pick = (k: string) => (typeof body?.[k] === "string" ? (body[k] as string).slice(0, 6000) : "");
  return NextResponse.json(fontParts({ batang: pick("batang"), gothic: pick("gothic"), bold: pick("bold") }));
}

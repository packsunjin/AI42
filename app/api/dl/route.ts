import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { currentUser } from "@/lib/auth";
import { keepFile } from "@/lib/handoff";
import { tooMany } from "@/lib/limit";

const MAX = 30 * 1024 * 1024;

/** 브라우저에서 만든 파일을 잠깐 맡긴다. 이름은 X-Name (encodeURIComponent) */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return jsonError(401, "로그인이 풀렸어요. 다시 로그인해 주세요.");
  if (tooMany(`dl:${user.id}`, 30, 10)) return jsonError(429, "파일을 너무 많이 받았어요. 잠깐 뒤에 다시 해 주세요.");
  if (Number(req.headers.get("content-length") ?? 0) > MAX) return jsonError(413, "파일이 너무 커요. 사진을 줄여 주세요.");
  let name = "";
  try {
    name = decodeURIComponent(req.headers.get("x-name") ?? "").replace(/[\\/\u0000-\u001f]/g, " ").trim().slice(0, 120);
  } catch {}
  const data = Buffer.from(await req.arrayBuffer());
  if (!name || !data.length || data.length > MAX) return jsonError(400, "파일을 받지 못했어요.");
  return NextResponse.json({ url: `/dl/${await keepFile(name, data)}/${encodeURIComponent(name)}` });
}

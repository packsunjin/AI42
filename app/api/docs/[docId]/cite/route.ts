import { NextResponse } from "next/server";
import { docContext, jsonError } from "@/lib/api";
import { tooMany } from "@/lib/limit";
import { parseRef, refKey, type Meta, type Ref } from "@/lib/cite";
import { checkSources } from "@/lib/sourceCheck";

export const maxDuration = 60;

/** 참고문헌 정리: 붙여 넣은 줄의 주소·DOI를 열어 실제 제목·저자·연도를 가져온다 (출처 확인과 같은 것, lib/sourceCheck.ts) */
export async function POST(req: Request, { params }: { params: Promise<{ docId: string }> }) {
  const ctx = await docContext((await params).docId, true);
  if ("error" in ctx) return ctx.error;
  const body = await req.json().catch(() => null);
  const text = typeof body?.text === "string" ? body.text.slice(0, 20_000) : "";
  const refs = (text as string).split("\n").map(parseRef).filter((r): r is Ref => !!r && !!(r.url || r.doi) && !r.ai);
  const list = [...new Map(refs.map((r) => [refKey(r), r] as const)).values()].slice(0, 20);
  if (!list.length) return NextResponse.json({ meta: {} });
  if (tooMany(`cite:${ctx.user.id}`, 10, 10)) return jsonError(429, "너무 자주 찾았어요. 10분 뒤에 다시 해 주세요.");
  const got = await checkSources(list.map((r, i) => ({ key: refKey(r), line: i, text: r.raw, url: r.url || undefined, doi: r.doi || undefined })));
  const meta: Record<string, Meta> = {};
  for (const c of got) if (c.title) meta[c.key] = { title: c.title, year: c.year, authors: c.authors, journal: c.journal, site: c.site };
  return NextResponse.json({ meta, found: Object.keys(meta).length, tried: list.length });
}

import { jsonError } from "@/lib/api";
import { currentUser } from "@/lib/auth";
import { classFor } from "@/lib/classes";
import { exportRows, setNumbers, toCsv, toNeisText } from "@/lib/seteukExport";
import { classSeteuk } from "@/lib/teacherSeteuk";

/*
 * 세특 반 전체 내보내기 파일 (이 수업 선생님만).
 * GET ?format=csv|txt: 고른 조각으로 지은 초안. POST {format, texts}: 화면에서 고친 글까지. PUT {numbers}: 학생 번호 저장.
 * (page.tsx 와 같은 폴더에는 route.ts 를 둘 수 없어서 /export/file 에 둔다)
 */

type Ctx = { params: Promise<{ id: string }> };

async function klass(ctx: Ctx) {
  const user = await currentUser();
  if (!user) return { error: jsonError(401, "로그인이 풀렸어요. 다시 로그인해 주세요.") };
  const c = classFor(Number((await ctx.params).id), user.id);
  if (!c) return { error: jsonError(404, "수업을 찾을 수 없어요.") };
  return { c };
}

function file(name: string, format: string, texts?: Record<string, string>, classId = 0) {
  const rows = exportRows(classId, texts);
  const day = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });
  const txt = format === "txt";
  const filename = `세특_${name}_${day}.${txt ? "txt" : "csv"}`;
  return new Response(txt ? "\uFEFF" + toNeisText(rows) : toCsv(rows), {
    headers: {
      "Content-Type": txt ? "text/plain; charset=utf-8" : "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="seteuk.${txt ? "txt" : "csv"}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
      "Cache-Control": "no-store",
    },
  });
}

export async function GET(req: Request, ctx: Ctx) {
  const k = await klass(ctx);
  if ("error" in k) return k.error;
  return file(k.c.name, new URL(req.url).searchParams.get("format") ?? "csv", undefined, k.c.id);
}

export async function POST(req: Request, ctx: Ctx) {
  const k = await klass(ctx);
  if ("error" in k) return k.error;
  const body = (await req.json().catch(() => null)) as { format?: string; texts?: Record<string, unknown> } | null;
  const texts: Record<string, string> = {};
  for (const [id, t] of Object.entries(body?.texts ?? {})) if (typeof t === "string") texts[id] = t;
  return file(k.c.name, body?.format ?? "csv", texts, k.c.id);
}

export async function PUT(req: Request, ctx: Ctx) {
  const k = await klass(ctx);
  if ("error" in k) return k.error;
  const body = (await req.json().catch(() => null)) as { numbers?: Record<string, unknown> } | null;
  const numbers: Record<string, number | null> = {};
  for (const [id, v] of Object.entries(body?.numbers ?? {})) numbers[id] = v === null || v === "" ? null : Number(v);
  return Response.json({ saved: setNumbers(k.c.id, numbers, classSeteuk(k.c.id)) });
}

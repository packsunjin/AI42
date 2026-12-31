import { jsonError } from "@/lib/api";
import { deckOfDoc } from "@/lib/deckStore";
import { photoResponse } from "@/lib/photo";
import { codeContext } from "@/lib/showCode";

/** 발표에 들어 있는 사진만 */
export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const ctx = codeContext(req.headers, (await params).code);
  if ("error" in ctx) return ctx.error;
  const name = new URL(req.url).searchParams.get("name") ?? "";
  const used = deckOfDoc(ctx.doc.id)?.slides.some((s) => s.pic?.t === "photo" && s.pic.name === name);
  return used ? photoResponse(ctx.doc.team_id, name) : jsonError(404, "발표에 없는 사진이에요.");
}

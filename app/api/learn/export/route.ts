import { exportAllowed, exportLines } from "@/lib/learn";

export const dynamic = "force-dynamic";

/** 학습용 내보내기 (JSONL, 가명 열쇠 없이). LEARN_EXPORT_TOKEN 이 없거나 틀리면 없는 주소처럼 404 */
export async function GET(req: Request) {
  if (!exportAllowed(req.headers.get("authorization"))) return new Response("Not Found", { status: 404 });
  return new Response(exportLines(), { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" } });
}

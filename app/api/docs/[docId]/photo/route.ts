import { docContext } from "@/lib/api";
import { photoResponse } from "@/lib/photo";

/** 글에 넣은 사진: [사진: 이름.jpg] */
export async function GET(req: Request, { params }: { params: Promise<{ docId: string }> }) {
  const ctx = await docContext((await params).docId);
  if ("error" in ctx) return ctx.error;
  return photoResponse(ctx.doc.team_id, new URL(req.url).searchParams.get("name") ?? "");
}

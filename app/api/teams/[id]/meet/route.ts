import { NextResponse } from "next/server";
import { jsonError, teamContext } from "@/lib/api";
import { meetView, setFree } from "@/lib/meet";

export const dynamic = "force-dynamic";

/** 모일 시간 표: 칸마다 되는 사람, 다 같이 되는 때, 정한 모임 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await teamContext((await params).id);
  if ("error" in ctx) return ctx.error;
  return NextResponse.json(meetView(ctx.team.id));
}

/** 내가 되는 때를 통째로 바꾼다: { slots: ["2026-12-28T14", …] } */
export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await teamContext((await params).id, true);
  if ("error" in ctx) return ctx.error;
  const body = await req.json().catch(() => null);
  const slots = body?.slots;
  if (!Array.isArray(slots) || slots.length > 300 || slots.some((s) => typeof s !== "string")) return jsonError(400, "칸을 다시 골라 주세요.");
  setFree(ctx.team.id, ctx.user.id, slots);
  return NextResponse.json(meetView(ctx.team.id));
}

/** 화면을 떠나며 브라우저가 보내는 것 (sendBeacon 은 POST 만 된다). 다른 사이트에서 보낸 것은 받지 않는다 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== req.headers.get("host")) return jsonError(403, "다른 곳에서 보낸 요청이에요.");
  return PUT(req, ctx);
}

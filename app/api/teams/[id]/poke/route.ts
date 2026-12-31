import { NextResponse } from "next/server";
import { jsonError, teamContext } from "@/lib/api";
import { poke } from "@/lib/notify";

/** { to }: 그 모둠원을 콕 찌른다 (하루 한 번). 선생님은 못 한다 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await teamContext((await params).id, true);
  if ("error" in ctx) return ctx.error;
  const d = await req.json().catch(() => null);
  const err = Number.isInteger(d?.to) ? poke(ctx.team.id, ctx.user.id, d.to) : "누구를 콕 찌를지 골라 주세요.";
  return err ? jsonError(400, err) : NextResponse.json({ ok: true });
}

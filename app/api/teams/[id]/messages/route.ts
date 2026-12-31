import { NextResponse } from "next/server";
import { jsonError, teamContext } from "@/lib/api";
import { recentMessages } from "@/lib/messages";
import { postMessage } from "@/lib/collab";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await teamContext((await params).id);
  if ("error" in ctx) return ctx.error;
  return NextResponse.json({ messages: recentMessages(ctx.team.id) });
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await teamContext((await params).id, true);
  if ("error" in ctx) return ctx.error;
  const body = await req.json().catch(() => null);
  const message = postMessage(ctx.team.id, ctx.user.id, String(body?.body ?? ""), false);
  if (typeof message === "string") return jsonError(400, message);
  return NextResponse.json({ message }, { status: 201 });
}

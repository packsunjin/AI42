import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { jsonError, teamContext } from "@/lib/api";
import { messageById, recentMessages } from "@/lib/messages";
import { publish } from "@/lib/events";

const MAX_LEN = 2000;

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await teamContext((await params).id);
  if ("error" in ctx) return ctx.error;
  return NextResponse.json({ messages: recentMessages(ctx.team.id) });
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await teamContext((await params).id);
  if ("error" in ctx) return ctx.error;

  const body = await req.json().catch(() => null);
  const text = typeof body?.body === "string" ? body.body.trim() : "";
  if (!text) return jsonError(400, "메시지를 입력해 주세요.");
  if (text.length > MAX_LEN) return jsonError(400, `메시지는 ${MAX_LEN}자까지 보낼 수 있어요.`);

  const { lastInsertRowid } = db
    .prepare("INSERT INTO messages (team_id, user_id, body) VALUES (?, ?, ?)")
    .run(ctx.team.id, ctx.user.id, text);
  const message = messageById(Number(lastInsertRowid));
  publish(ctx.team.id, { type: "message", message });
  return NextResponse.json({ message }, { status: 201 });
}

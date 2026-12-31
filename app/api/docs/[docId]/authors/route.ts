import { NextResponse } from "next/server";
import { docContext } from "@/lib/api";
import { all } from "@/lib/db";

/** Yjs 편집기 번호 → 사람 (편집기에서 "쓴 사람 색"을 칠하는 데 쓴다) */
export async function GET(_req: Request, { params }: { params: Promise<{ docId: string }> }) {
  const ctx = await docContext((await params).docId);
  if ("error" in ctx) return ctx.error;
  const rows = all<{ client: number; user_id: number; name: string }>(
    "SELECT c.client, c.user_id, u.name FROM doc_clients c JOIN users u ON u.id = c.user_id WHERE c.doc_id = ?",
    ctx.doc.id,
  );
  return NextResponse.json({
    clients: Object.fromEntries(rows.map((r) => [String(r.client), r.user_id])),
    people: Object.fromEntries(rows.map((r) => [String(r.user_id), r.name])),
  });
}

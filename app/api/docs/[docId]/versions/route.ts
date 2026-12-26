import { NextResponse } from "next/server";
import { docContext } from "@/lib/api";
import { all } from "@/lib/db";

/** 키워드 우주 "시간 여행": 저장된 버전의 글 (오래된 것부터, 많으면 고르게 30개만) */
export async function GET(_req: Request, { params }: { params: Promise<{ docId: string }> }) {
  const ctx = await docContext((await params).docId);
  if ("error" in ctx) return ctx.error;
  const rows = all<{ id: number; at: string; name: string | null; text: string }>(
    `SELECT v.id, v.created_at at, u.name, v.text FROM doc_versions v LEFT JOIN users u ON u.id = v.user_id
     WHERE v.doc_id = ? ORDER BY v.id`,
    ctx.doc.id,
  );
  const keep = 30;
  const picked =
    rows.length <= keep ? rows : Array.from({ length: keep }, (_, i) => rows[Math.round((i * (rows.length - 1)) / (keep - 1))]);
  return NextResponse.json(picked.filter((r) => r.text.trim()));
}

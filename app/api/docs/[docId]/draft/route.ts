import { NextResponse } from "next/server";
import { docContext, jsonError } from "@/lib/api";
import { addedIn } from "@/lib/added";
import { toB64 } from "@/lib/b64";
import { logActivity } from "@/lib/db";
import { docText, putDraft, undoDraft } from "@/lib/docs";
import { placeDraft, type Where } from "@/lib/draft";
import { publish } from "@/lib/events";
import { AIS, JOBS, LOCAL_AI } from "@/lib/request";

const MAX = 60_000;

/**
 * 쓰던 AI에게 받은 글을 넣는다: { text, via, job, more, where, pasted } 또는 되돌린다: { undo: 번호 }.
 * more 는 부탁할 때 더 적은 재료다. 거기 있는 숫자는 AI가 지어낸 것으로 보지 않는다.
 */
export async function POST(req: Request, { params }: { params: Promise<{ docId: string }> }) {
  const ctx = await docContext((await params).docId, true);
  if ("error" in ctx) return ctx.error;
  const { doc, user } = ctx;
  const d = await req.json().catch(() => null);
  const send = (update: Uint8Array, more: object) => {
    publish(doc.team_id, { type: "doc", docId: doc.id, update: toB64(update) });
    return NextResponse.json({ update: toB64(update), ...more });
  };
  if (d?.undo) {
    const update = undoDraft(doc.id, user.id, Number(d.undo));
    return update ? send(update, {}) : jsonError(409, "이미 되돌린 글이에요.");
  }

  const text = String(d?.text ?? "");
  if (text.length > MAX) return jsonError(400, "글이 너무 길어요. 나눠서 넣어 주세요.");
  const now = docText(doc.id);
  const more = String(d?.more ?? "").slice(0, 3000);
  const where = ["split", "all", "end"].includes(d?.where) || Number.isInteger(d?.where) ? (d.where as Where) : undefined;
  const put = placeDraft(now, text, where);
  if (!put.edits.length) return jsonError(400, "넣을 글을 찾지 못했어요. AI가 써 준 글을 통째로 붙여 넣어 주세요.");
  const added = addedIn(`${now}\n${more}`, put.text);
  const { id, update } = putDraft(doc.id, user.id, put.edits, {
    via: [LOCAL_AI, ...AIS].includes(d?.via) ? d.via : "다른 AI",
    job: JOBS.some((j) => j.id === d?.job) ? d.job : "",
    request: more,
    places: put.got,
    added,
    pasted: Math.min(Math.max(0, Number(d?.pasted) || 0), text.length),
  });
  logActivity(doc.team_id, user.id, "doc.draft", doc.title);
  return send(update, { id, got: put.got.length, added });
}

import { NextResponse } from "next/server";
import fs from "node:fs/promises";
import { db, logActivity } from "@/lib/db";
import { currentUser } from "@/lib/auth";
import { isMember, roleIn, TEACHER_READ_ONLY } from "@/lib/teams";
import { jsonError } from "@/lib/api";
import { getFile, storedPath } from "@/lib/files";
import { dropFile, getFileBytes } from "@/lib/cloud";
import { publish } from "@/lib/events";

/** Plain-ASCII name for old clients; modern browsers use the UTF-8 filename* instead. */
const asciiFallback = (name: string) => name.replace(/[^\x20-\x7e]|["\\]/g, "_");

async function resolve(fileIdParam: string) {
  const user = await currentUser();
  if (!user) return { error: jsonError(401, "로그인이 풀렸어요. 다시 로그인해 주세요.") };
  const file = getFile(Number(fileIdParam));
  // Same 404 for "missing" and "not your team" so file ids don't leak.
  if (!file || !isMember(file.team_id, user.id)) return { error: jsonError(404, "파일을 찾을 수 없어요.") };
  return { user, file };
}

export async function GET(_req: Request, { params }: { params: Promise<{ fileId: string }> }) {
  const ctx = await resolve((await params).fileId);
  if ("error" in ctx) return ctx.error;
  const data = await fs.readFile(storedPath(ctx.file)).catch(() => getFileBytes(ctx.file.stored_name, ctx.file.size).catch(() => null));
  if (!data) return jsonError(404, "파일을 찾을 수 없어요.");
  return new Response(new Uint8Array(data), {
    headers: {
      // Always download, never render inline: uploaded HTML/SVG must not run on our origin.
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="${asciiFallback(ctx.file.name)}"; filename*=UTF-8''${encodeURIComponent(ctx.file.name)}`,
      "Content-Length": String(data.length),
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ fileId: string }> }) {
  const ctx = await resolve((await params).fileId);
  if ("error" in ctx) return ctx.error;
  if (roleIn(ctx.file.team_id, ctx.user.id) === "teacher") return jsonError(403, TEACHER_READ_ONLY);
  const owner = db.prepare("SELECT owner_id FROM teams WHERE id = ?").get(ctx.file.team_id) as { owner_id: number };
  if (ctx.file.uploader_id !== ctx.user.id && owner.owner_id !== ctx.user.id)
    return jsonError(403, "올린 사람이나 모둠장만 지울 수 있어요.");

  db.prepare("DELETE FROM files WHERE id = ?").run(ctx.file.id);
  await fs.rm(storedPath(ctx.file), { force: true });
  void dropFile(ctx.file.stored_name, ctx.file.size).catch(() => {});
  logActivity(ctx.file.team_id, ctx.user.id, "file.delete", ctx.file.name);
  publish(ctx.file.team_id, { type: "files" });
  return NextResponse.json({ ok: true });
}

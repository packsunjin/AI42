import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { db, logActivity, UPLOAD_DIR } from "@/lib/db";
import { jsonError, teamContext } from "@/lib/api";
import { listFiles, MAX_FILE_BYTES } from "@/lib/files";
import { publish } from "@/lib/events";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await teamContext((await params).id);
  if ("error" in ctx) return ctx.error;
  return NextResponse.json({ files: listFiles(ctx.team.id) });
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await teamContext((await params).id, true);
  if ("error" in ctx) return ctx.error;

  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > MAX_FILE_BYTES + 64 * 1024) return jsonError(413, "파일은 20MB까지 올릴 수 있어요.");

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File) || file.size === 0) return jsonError(400, "파일을 선택해 주세요.");
  if (file.size > MAX_FILE_BYTES) return jsonError(413, "파일은 20MB까지 올릴 수 있어요.");

  // Never trust the client's filename for the path on disk.
  const name = path.basename(file.name).slice(0, 200) || "file";
  const storedName = randomUUID();
  const dir = path.join(UPLOAD_DIR, String(ctx.team.id));
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, storedName), Buffer.from(await file.arrayBuffer()));

  db.prepare(
    "INSERT INTO files (team_id, uploader_id, name, mime, size, stored_name) VALUES (?, ?, ?, ?, ?, ?)",
  ).run(ctx.team.id, ctx.user.id, name, file.type || "application/octet-stream", file.size, storedName);
  logActivity(ctx.team.id, ctx.user.id, "file.upload", name);
  publish(ctx.team.id, { type: "files" });
  return NextResponse.json({ ok: true }, { status: 201 });
}

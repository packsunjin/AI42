import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { db, logActivity, UPLOAD_DIR } from "@/lib/db";
import { jsonError, teamContext } from "@/lib/api";
import { listFiles } from "@/lib/files";
import { putFile } from "@/lib/cloud";
import { LIMITS, limitsFor, usePass } from "@/lib/plan";
import { publish } from "@/lib/events";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await teamContext((await params).id);
  if ("error" in ctx) return ctx.error;
  return NextResponse.json({ files: listFiles(ctx.team.id) });
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await teamContext((await params).id, true);
  if ("error" in ctx) return ctx.error;

  const mb = limitsFor(ctx.team.id).fileMB;
  const max = mb * 1024 * 1024;
  const tooBig = `이 모둠은 파일을 ${mb}MB까지 올릴 수 있어요.` + (mb < 100 ? " 모둠 패스가 있으면 100MB까지 돼요." : "");
  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > max + 64 * 1024) return jsonError(413, tooBig);

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File) || file.size === 0) return jsonError(400, "파일을 선택해 주세요.");
  if (file.size > max) return jsonError(413, tooBig);
  if (file.size > LIMITS.free.fileMB * 1024 * 1024) usePass(ctx.team.id);

  // Never trust the client's filename for the path on disk.
  const name = path.basename(file.name).normalize("NFC").slice(0, 200) || "file"; // 맥은 한글을 풀어서(ㅎㅏㄴ) 보낸다
  const storedName = randomUUID();
  const dir = path.join(UPLOAD_DIR, String(ctx.team.id));
  await fs.mkdir(dir, { recursive: true });
  const data = Buffer.from(await file.arrayBuffer());
  await fs.writeFile(path.join(dir, storedName), data);
  try {
    await putFile(storedName, data);
  } catch (e) {
    console.error("[저장] 파일을 올리지 못했어요:", (e as Error).message);
    await fs.rm(path.join(dir, storedName), { force: true });
    return jsonError(502, "파일을 저장하지 못했어요. 잠시 뒤 다시 올려 주세요.");
  }

  db.prepare(
    "INSERT INTO files (team_id, uploader_id, name, mime, size, stored_name) VALUES (?, ?, ?, ?, ?, ?)",
  ).run(ctx.team.id, ctx.user.id, name, file.type || "application/octet-stream", file.size, storedName);
  logActivity(ctx.team.id, ctx.user.id, "file.upload", name);
  publish(ctx.team.id, { type: "files" });
  return NextResponse.json({ ok: true }, { status: 201 });
}

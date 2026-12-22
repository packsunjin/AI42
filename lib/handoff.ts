import "server-only";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

/*
 * 카카오톡 같은 앱 안의 브라우저는 화면에서 만든 파일을 저장하지 못한다.
 * 그래서 파일을 잠깐 서버에 두고, 10분 동안만 열리는 주소로 다시 받게 한다.
 */
const DIR = path.join(os.tmpdir(), "geuljari-dl");
const MINUTES = 10;
const g = globalThis as unknown as { __handoff?: Map<string, string> };
const names = (g.__handoff ??= new Map());

export async function keepFile(name: string, data: Buffer): Promise<string> {
  const token = crypto.randomBytes(24).toString("base64url");
  await fs.mkdir(DIR, { recursive: true });
  await fs.writeFile(path.join(DIR, token), data);
  names.set(token, name);
  setTimeout(() => {
    names.delete(token);
    void fs.rm(path.join(DIR, token), { force: true });
  }, MINUTES * 60_000).unref();
  return token;
}

export async function takeFile(token: string): Promise<{ name: string; data: Buffer } | null> {
  const name = names.get(token);
  const data = name ? await fs.readFile(path.join(DIR, token)).catch(() => null) : null;
  return name && data ? { name, data } : null;
}

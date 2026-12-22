import "server-only";
import fs from "node:fs/promises";
import { listFiles, storedPath } from "./files";
import { getFileBytes } from "./cloud";
import { jsonError } from "./api";

/** 파일 앞부분을 보고 진짜 사진인지 가린다. 이름만 .jpg 인 HTML·SVG 가 우리 주소에서 열리지 않게 */
export function imageType(b: Uint8Array): string | null {
  const s = String.fromCharCode(...b.slice(0, 12));
  if (s.startsWith("\x89PNG\r\n\x1a\n")) return "image/png";
  if (s.startsWith("\xff\xd8\xff")) return "image/jpeg";
  if (s.startsWith("GIF8")) return "image/gif";
  if (s.startsWith("RIFF") && s.slice(8) === "WEBP") return "image/webp";
  return null;
}

/** 자료실에서 이름으로 사진을 찾아 화면에 보여 준다. 같은 이름이 여럿이면 가장 나중에 올린 것 */
export async function photoResponse(teamId: number, name: string): Promise<Response> {
  const want = name.normalize("NFC").trim().toLowerCase();
  const file = want ? listFiles(teamId).find((f) => f.name.normalize("NFC").trim().toLowerCase() === want) : undefined;
  const none = jsonError(404, "자료실에 이 이름의 사진이 없어요.");
  if (!file) return none;
  const data = await fs.readFile(storedPath(file)).catch(() => getFileBytes(file.stored_name, file.size).catch(() => null));
  const type = data && imageType(data);
  if (!data || !type) return none;
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": type,
      "Content-Length": String(data.length),
      "Content-Disposition": "inline",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=300",
    },
  });
}

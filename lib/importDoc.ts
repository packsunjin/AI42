import "server-only";
import mammoth from "mammoth";
import JSZip from "jszip";

/*
 * 다른 곳에서 쓰던 글을 가져온다.
 * 구글 문서: 파일 > 다운로드 > Microsoft Word(.docx) 또는 일반 텍스트(.txt)
 * 한글: .hwpx (한글 2014 이후 기본 저장 형식)
 */

export const IMPORT_ACCEPT = ".docx,.txt,.md,.hwpx";
const MAX = 5 * 1024 * 1024;

export async function importText(file: File): Promise<{ text: string } | { error: string }> {
  if (file.size > MAX) return { error: "가져올 파일은 5MB까지예요." };
  const name = file.name.toLowerCase();
  const buf = Buffer.from(await file.arrayBuffer());
  let text = "";
  try {
    if (name.endsWith(".docx")) text = (await mammoth.extractRawText({ buffer: buf })).value;
    else if (name.endsWith(".hwpx")) text = await hwpx(buf);
    else if (name.endsWith(".txt") || name.endsWith(".md")) text = buf.toString("utf8");
    else return { error: ".docx, .hwpx, .txt 파일만 가져올 수 있어요. (.hwp는 한글에서 .hwpx로 저장해 주세요)" };
  } catch {
    return { error: "파일을 읽지 못했어요. 파일이 깨지지 않았는지 확인해 주세요." };
  }
  text = text.replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (!text) return { error: "파일에 글이 없어요." };
  return { text: text.slice(0, 200_000) };
}

/** hwpx = zip 안의 Contents/section0.xml ... 에 문단(<hp:p>)과 글자(<hp:t>)가 있다 */
async function hwpx(buf: Buffer): Promise<string> {
  const zip = await JSZip.loadAsync(buf);
  const names = Object.keys(zip.files)
    .filter((n) => /^Contents\/section\d+\.xml$/.test(n))
    .sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]));
  const out: string[] = [];
  for (const n of names) {
    const xml = await zip.files[n].async("string");
    for (const p of xml.match(/<hp:p[\s>][\s\S]*?<\/hp:p>/g) ?? []) {
      const t = [...p.matchAll(/<hp:t(?:\s[^>]*)?>([\s\S]*?)<\/hp:t>/g)].map((m) => m[1].replace(/<[^>]+>/g, "")).join("");
      out.push(decode(t));
    }
  }
  return out.join("\n");
}

const decode = (s: string) =>
  s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");

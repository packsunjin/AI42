import "server-only";
import mammoth from "mammoth";
import JSZip from "jszip";
import { isHeading } from "./docView";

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
    if (name.endsWith(".docx")) text = fromHtml((await mammoth.convertToHtml({ buffer: buf }, { convertImage: mammoth.images.imgElement(async () => ({ src: "" })) })).value);
    else if (name.endsWith(".hwpx")) text = await hwpx(buf);
    else if (name.endsWith(".txt") || name.endsWith(".md")) text = buf.toString("utf8");
    else return { error: ".docx, .hwpx, .txt 파일만 가져올 수 있어요. (.hwp는 한글에서 .hwpx로 저장해 주세요)" };
  } catch {
    return { error: "파일을 읽지 못했어요. 파일이 깨지지 않았는지 확인해 주세요." };
  }
  text = text
    .replace(/\r\n?/g, "\n")
    .replace(/\n[ \n]*\n(?=[^\n]*\t)/g, "\n") // 표 이름과 표 사이의 빈 줄
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (!text) return { error: "파일에 글이 없어요." };
  return { text: text.slice(0, 200_000) };
}

/** 표는 탭으로 나눈 줄로 (lib/blocks.ts). 한 칸짜리 표는 글을 두른 상자라서 그냥 글로 */
const tableLines = (rows: string[][]) => rows.map((r) => r.map((c) => c.replace(/\s+/g, " ").trim()).join("\t"));

/** hwpx = zip 안의 Contents/section0.xml ... 에 문단(<hp:p>)과 글자(<hp:t>)가 있다. 표 칸 안에도 문단이 있어서 안쪽 표부터 푼다 */
async function hwpx(buf: Buffer): Promise<string> {
  const zip = await JSZip.loadAsync(buf);
  const names = Object.keys(zip.files)
    .filter((n) => /^Contents\/section\d+\.xml$/.test(n))
    .sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]));
  const said = (xml: string) =>
    (xml.match(/<hp:p[\s>][\s\S]*?<\/hp:p>/g) ?? []).map((p) => [...p.matchAll(/<hp:t(?:\s[^>]*)?>([\s\S]*?)<\/hp:t>/g)].map((m) => m[1].replace(/<hp:tab[^>]*>/g, " ").replace(/<hp:lineBreak[^>]*>/g, "\n").replace(/<[^>]+>/g, "")).join(""));
  const out: string[] = [];
  for (const n of names) {
    let xml = (await zip.files[n].async("string")).replace(/<hp:(header|footer|footNote|endNote)[\s>][\s\S]*?<\/hp:\1>/g, "");
    const inner = /<hp:tbl[\s>](?:(?!<hp:tbl[\s>])[\s\S])*?<\/hp:tbl>/g;
    for (let i = 0; i < 5 && inner.test(xml); i++)
      xml = xml.replace(inner, (t) => {
        const cells = (t.match(/<hp:tr[\s>][\s\S]*?<\/hp:tr>/g) ?? []).map((r) => (r.match(/<hp:tc[\s>][\s\S]*?<\/hp:tc>/g) ?? []).map(said));
        const lines = Math.max(0, ...cells.map((r) => r.length)) < 2 ? cells.flat(2) : tableLines(cells.map((r) => r.map((c) => c.join(" "))));
        return `<hp:t>\n${lines.join("\n")}\n</hp:t>`;
      });
    out.push(...said(xml).map((l) => (l.startsWith("\n") ? l.replace(/^\n|\n$/g, "") : l)));
  }
  return decode(out.join("\n"));
}

/** 워드 파일은 HTML 로 바꾼 다음 줄로 푼다 */
function fromHtml(html: string): string {
  const plain = (s: string) => s.replace(/<br\s*\/?>/g, "\n").replace(/<[^>]+>/g, "");
  return decode(
    html
      .replace(/<table>[\s\S]*?<\/table>/g, (t) => {
        const cells = (t.match(/<tr>[\s\S]*?<\/tr>/g) ?? []).map((r) => (r.match(/<t[dh][^>]*>[\s\S]*?<\/t[dh]>/g) ?? []).map((c) => plain(c.replace(/<\/p>/g, " ")).trim()));
        return `\n${(Math.max(0, ...cells.map((r) => r.length)) < 2 ? cells.flat() : tableLines(cells)).join("\n")}\n`;
      })
      // 워드에서 제목 모양이던 줄은 여기서도 소제목으로 보이게
      .replace(/<h[1-6]>([\s\S]*?)<\/h[1-6]>/g, (_, t: string) => (plain(t).trim() ? `\n${isHeading(plain(t).trim()) ? "" : "■ "}${plain(t).trim()}\n` : ""))
      .replace(/<ol>([\s\S]*?)<\/ol>/g, (_, t: string) => {
        let n = 0;
        return t.replace(/<li>/g, () => `<li>${++n}. `);
      })
      .replace(/<ul>([\s\S]*?)<\/ul>/g, (_, t: string) => t.replace(/<li>/g, "<li>- "))
      .replace(/<\/(p|li)>/g, "\n")
      .replace(/<br\s*\/?>/g, "\n")
      .replace(/<[^>]+>/g, ""),
  );
}

const decode = (s: string) =>
  s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&(apos|#39);/g, "'").replace(/&amp;/g, "&");

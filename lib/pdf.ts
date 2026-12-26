import type { Measure, Page } from "./pages";
import { A4, faceOf, type Look, type LookId } from "./pages";
import type { Face } from "./fontWidths";
import type { PaperBlock } from "./paper";

/*
 * 완성본을 PDF 로. 쪽에 놓는 것은 lib/pages.ts 가 하고, 여기서는 그대로 옮겨 적기만 한다.
 * 글자는 그림이 아니라 진짜 글자라서 복사, 검색, 표절 검사가 된다. 글꼴은 쓴 글자만 서버에서 받아 넣는다 (lib/fontPart.ts).
 */

/** 서버가 잘라 준 글꼴. glyphs: 글자 → [글꼴 안 번호, 폭(1000 기준)] */
export type FontPart = { data: string; length: number; glyphs: Record<string, [number, number]>; ascent: number; descent: number; box: number[] };
export type Fonts = Record<Face, FontPart[]>;
/** 사진: jpg 는 그대로, 나머지는 색 값(RGB)으로 */
export type PdfImage = { w: number; h: number; jpg?: Uint8Array; gray?: boolean; rgb?: Uint8Array };

const latin = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));
const hex = (n: number, len = 4) => n.toString(16).toUpperCase().padStart(len, "0");
const utf16 = (s: string) => [...Array(s.length)].map((_, i) => hex(s.charCodeAt(i))).join("");
const num = (n: number) => String(Math.round(n * 100) / 100);

async function pack(data: Uint8Array): Promise<{ data: Uint8Array; filter: string }> {
  if (typeof CompressionStream === "undefined") return { data, filter: "" }; // 옛 브라우저: 줄이지 않고 그대로
  const out = new Response(new Blob([data as BlobPart]).stream().pipeThrough(new CompressionStream("deflate")));
  return { data: new Uint8Array(await out.arrayBuffer()), filter: "/Filter /FlateDecode " };
}

const find = (fonts: Fonts, face: Face, ch: string) => {
  const list = fonts[face];
  for (let i = 0; i < list.length; i++) if (list[i].glyphs[ch]) return { i, g: list[i].glyphs[ch] };
  return null;
};
export const widthsOf = (fonts: Fonts, dotum: boolean): Measure => (ch, l) => (find(fonts, dotum && !l.gothic ? "gothic" : faceOf(l), ch)?.g[1] ?? 1000) / 1000;

export async function makePdf(pages: Page[], looks: Record<LookId, Look>, o: { title: string; author: string; dotum: boolean; fonts: Fonts; images: Map<PaperBlock, PdfImage> }): Promise<Blob> {
  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let size = 0;
  const write = (d: Uint8Array | string) => {
    const b = typeof d === "string" ? latin(d) : d;
    parts.push(b);
    size += b.length;
  };
  let count = 0;
  const reserve = () => ++count;
  const object = (id: number, body: string, stream?: Uint8Array) => {
    offsets[id] = size;
    write(`${id} 0 obj\n${stream ? body.replace(/>>$/, `/Length ${stream.length} >>`) : body}\n`);
    if (stream) {
      write("stream\n");
      write(stream);
      write("\nendstream\n");
    }
    write("endobj\n");
  };
  write("%PDF-1.7\n%\xe2\xe3\xcf\xd3\n");
  const [catalog, tree, info, resources] = [reserve(), reserve(), reserve(), reserve()];

  // 글꼴: 쓴 것만
  const fontIds: string[] = [];
  const nameOf = (face: Face, i: number) => `${face}${i}`;
  for (const face of Object.keys(o.fonts) as Face[]) {
    for (const [i, f] of o.fonts[face].entries()) {
      const [font, cid, desc, file, uni] = [reserve(), reserve(), reserve(), reserve(), reserve()];
      const name = `GEULJA+${face}${i}`;
      const used = Object.entries(f.glyphs).sort((a, b) => a[1][0] - b[1][0]);
      fontIds.push(`/${nameOf(face, i)} ${font} 0 R`);
      object(font, `<< /Type /Font /Subtype /Type0 /BaseFont /${name} /Encoding /Identity-H /DescendantFonts [${cid} 0 R] /ToUnicode ${uni} 0 R >>`);
      object(cid, `<< /Type /Font /Subtype /CIDFontType2 /BaseFont /${name} /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ${desc} 0 R /CIDToGIDMap /Identity /DW 1000 /W [${used.map(([, [g, w]]) => `${g} [${w}]`).join(" ")}] >>`);
      object(desc, `<< /Type /FontDescriptor /FontName /${name} /Flags 4 /FontBBox [${f.box.join(" ")}] /ItalicAngle 0 /Ascent ${f.ascent} /Descent ${f.descent} /CapHeight 700 /StemV ${face === "bold" ? 140 : 80} /FontFile2 ${file} 0 R >>`);
      object(file, `<< /Length1 ${f.length} /Filter /FlateDecode >>`, Uint8Array.from(atob(f.data), (c) => c.charCodeAt(0)));
      const maps: string[] = [];
      for (let k = 0; k < used.length; k += 100) maps.push(`${Math.min(100, used.length - k)} beginbfchar\n${used.slice(k, k + 100).map(([ch, [g]]) => `<${hex(g)}> <${utf16(ch)}>`).join("\n")}\nendbfchar`);
      const map = await pack(latin(`/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n${maps.join("\n")}\nendcmap\nCMapName currentdict /CMap defineresource pop\nend\nend`));
      object(uni, `<< ${map.filter}>>`, map.data);
    }
  }

  const imageIds: string[] = [];
  const images = new Map<PaperBlock, string>();
  for (const [block, im] of o.images) {
    const id = reserve();
    images.set(block, `im${id}`);
    imageIds.push(`/im${id} ${id} 0 R`);
    const head = `<< /Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /BitsPerComponent 8 /ColorSpace /Device${im.gray ? "Gray" : "RGB"} `;
    if (im.jpg) object(id, `${head}/Filter /DCTDecode >>`, im.jpg);
    else {
      const d = await pack(im.rgb!);
      object(id, `${head}${d.filter}>>`, d.data);
    }
  }

  /** 한 줄. 글자마다 글꼴이 다를 수 있어서 (나눔명조에 없는 기호) 글꼴이 바뀌는 곳에서 끊는다 */
  const line = (text: string, look: Look, x: number, y: number, gap: number) => {
    const face = o.dotum && !look.gothic ? "gothic" : faceOf(look);
    const runs: { font: number; codes: string }[] = [];
    for (const ch of text) {
      const f = find(o.fonts, face, ch) ?? find(o.fonts, face, "□");
      if (!f) continue;
      let r = runs[runs.length - 1];
      if (!r || r.font !== f.i) runs.push((r = { font: f.i, codes: "<" }));
      r.codes += hex(f.g[0]);
      if (ch === " " && gap) r.codes += `> ${num((-gap * 1000) / look.size)} <`;
    }
    return `BT 1 0 0 1 ${num(x)} ${num(A4.h - y)} Tm ${runs.map((r) => `/${nameOf(face, r.font)} ${num(look.size)} Tf [${r.codes}>] TJ`).join(" ")} ET`;
  };

  const kids: number[] = [];
  for (const p of pages) {
    const ops: string[] = [];
    for (const it of p.items) {
      if (it.t === "box") {
        const r = `${num(it.x)} ${num(A4.h - it.y - it.h)} ${num(it.w)} ${num(it.h)} re`;
        ops.push(it.fill ? `0.933 0.945 0.973 rg ${r} B 0 g` : `${r} S`);
      } else if (it.t === "pic") {
        const im = images.get(it.block);
        if (im) ops.push(`q ${num(it.w)} 0 0 ${num(it.h)} ${num(it.x)} ${num(A4.h - it.y - it.h)} cm /${im} Do Q`);
      } else ops.push(line(it.text, looks[it.look], it.x, it.y, it.gap));
    }
    if (p.no) {
      const t = `- ${p.no} -`;
      const w = [...t].reduce((n, ch) => n + (find(o.fonts, "gothic", ch)?.g[1] ?? 500), 0) / 1000;
      ops.push(line(t, looks.page, (A4.w - w * looks.page.size) / 2, A4.h - 46, 0));
    }
    const [page, content] = [reserve(), reserve()];
    const d = await pack(latin(`0.5 w\n${ops.join("\n")}`));
    object(content, `<< ${d.filter}>>`, d.data);
    object(page, `<< /Type /Page /Parent ${tree} 0 R /MediaBox [0 0 ${A4.w} ${A4.h}] /Resources ${resources} 0 R /Contents ${content} 0 R >>`);
    kids.push(page);
  }
  const now = new Date().toISOString().replace(/[-:T]|\..+/g, "");
  object(resources, `<< /Font << ${fontIds.join(" ")} >> /XObject << ${imageIds.join(" ")} >> >>`);
  object(tree, `<< /Type /Pages /Count ${kids.length} /Kids [${kids.map((k) => `${k} 0 R`).join(" ")}] >>`);
  object(info, `<< /Title <FEFF${utf16(o.title)}> /Author <FEFF${utf16(o.author)}> /CreationDate (D:${now}Z) >>`);
  object(catalog, `<< /Type /Catalog /Pages ${tree} 0 R /Lang (ko-KR) /ViewerPreferences << /DisplayDocTitle true >> >>`);
  const start = size;
  write(`xref\n0 ${count + 1}\n0000000000 65535 f \n${[...Array(count)].map((_, i) => `${String(offsets[i + 1]).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${count + 1} /Root ${catalog} 0 R /Info ${info} 0 R >>\nstartxref\n${start}\n%%EOF`);
  return new Blob(parts as BlobPart[], { type: "application/pdf" });
}

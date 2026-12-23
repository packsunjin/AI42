"use client";

import { later } from "./later";
import { sectionText, type Cover, type Paper, type PaperBlock, type Pics } from "./paper";
import { flowOf, looksOf, pagesOf } from "./pages";
import type { Fonts, PdfImage } from "./pdf";
import { pdfImage, type Loaded } from "./usePics";

export type FileKind = "hwpx" | "docx" | "pdf";

/** 완성본을 파일로. 만드는 코드는 누를 때만 받아 온다 */
export async function makeFile(kind: FileKind, paper: Paper, cover: Cover, loaded: (b: PaperBlock) => Loaded | null | undefined): Promise<Blob> {
  const pics: Pics = new Map();
  const images = new Map<PaperBlock, PdfImage>();
  for (const b of paper.sections.flatMap((s) => s.blocks)) {
    const l = loaded(b);
    if (!l) continue;
    pics.set(b, l.pic);
    if (kind === "pdf") images.set(b, await pdfImage(l));
  }
  if (kind === "hwpx") return (await later(import("./hwpx"))).makeHwpx(paper, cover, pics, [paper.title, ...paper.sections.map((s) => `${s.title}\n${sectionText(s)}`)].join("\n\n"));
  if (kind === "docx") return (await later(import("./docx"))).makeDocx(paper, cover, pics);

  const { makePdf, widthsOf } = await later(import("./pdf"));
  const dotum = cover.font === "dotum";
  const looks = looksOf(cover);
  const flow = flowOf(paper, cover, (b) => pics.get(b));
  const want = { batang: "", gothic: "- 0123456789", bold: "" };
  for (const f of flow) {
    if (f.t === "text") want[looks[f.look].bold ? "bold" : looks[f.look].gothic || dotum ? "gothic" : "batang"] += f.text;
    if (f.t !== "table") continue;
    want.bold += f.rows.map((r, i) => (f.side ? r[0] : i ? "" : r.join(""))).join("");
    want[dotum ? "gothic" : "batang"] += f.rows.flat().join("");
  }
  const once = (s: string) => [...new Set(s)].join("");
  const res = await fetch("/api/font", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ batang: once(want.batang), gothic: once(want.gothic), bold: once(want.bold) }) });
  const fonts = await res.json().catch(() => null);
  if (!res.ok) throw new Error(fonts?.error ?? "글꼴을 받지 못했어요. 인터넷을 확인하고 다시 해 주세요.");
  const pages = pagesOf(flow, looks, widthsOf(fonts as Fonts, dotum));
  return makePdf(pages, looks, { title: paper.title, author: cover.who.split("\n").filter(Boolean).join(", "), dotum, fonts, images });
}

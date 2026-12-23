"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { photoUrl } from "@/components/PhotoDialog";
import { chartHeight, chartPng } from "./chartDraw";
import type { PaperBlock, Pic } from "./paper";
import type { PdfImage } from "./pdf";

export type Loaded = { url: string; pic: Pic };
type Picture = Extract<PaperBlock, { t: "chart" | "photo" }>;
const keyOf = (b: Picture) => (b.t === "chart" ? `그래프 ${JSON.stringify([b.kind, b.data])}` : `사진 ${b.name}`);

export const pixels = (bmp: ImageBitmap, max: number) => {
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  [c.width, c.height] = [Math.round(bmp.width * k), Math.round(bmp.height * k)];
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  return { c, ctx };
};

/** 사진 열기. 휴대폰 사진은 돌려 찍은 방향이 파일 안에 따로 적혀 있다. 한 번 그려서 바로 세운다 */
export async function openPhoto(url: string) {
  const res = await fetch(url);
  if (!res.ok) return null;
  const { c } = pixels(await createImageBitmap(await res.blob(), { imageOrientation: "from-image" }), 1600);
  const blob = await new Promise<Blob>((ok, no) => c.toBlob((x) => (x ? ok(x) : no(new Error())), "image/jpeg", 0.88));
  return { blob, w: c.width, h: c.height };
}

async function load(b: Picture, docId: number): Promise<Loaded | null> {
  let blob: Blob;
  let [w, h] = [0, 0];
  if (b.t === "chart") {
    blob = await chartPng(b.data, b.kind);
    [w, h] = [1680, 3 * chartHeight(b.data, b.kind)];
  } else {
    const got = await openPhoto(photoUrl(docId, b.name));
    if (!got) return null;
    ({ blob, w, h } = got);
  }
  return { url: URL.createObjectURL(blob), pic: { data: new Uint8Array(await blob.arrayBuffer()), ext: b.t === "chart" ? "png" : "jpg", w, h } };
}

/** 완성본에 들어갈 그래프와 사진. undefined: 아직 여는 중, null: 자료실에 없음 */
export function usePics(blocks: PaperBlock[], docId: number) {
  const cache = useRef(new Map<string, Loaded | null>());
  const [turn, setTurn] = useState(0);
  const list = blocks.filter((b): b is Picture => b.t === "chart" || b.t === "photo");
  const keys = list.map(keyOf).join("\n");
  useEffect(() => {
    let live = true;
    void (async () => {
      for (const b of list) {
        if (cache.current.has(keyOf(b))) continue;
        const got = await load(b, docId).catch(() => null);
        if (!live) return void (got && URL.revokeObjectURL(got.url));
        cache.current.set(keyOf(b), got);
        setTurn((n) => n + 1);
      }
    })();
    return () => {
      live = false;
    };
  }, [keys, docId]); // eslint-disable-line react-hooks/exhaustive-deps
  return useMemo(() => {
    const of = (b: PaperBlock) => (b.t === "chart" || b.t === "photo" ? cache.current.get(keyOf(b)) : null);
    return { of, turn, ready: list.every((b) => of(b) !== undefined) };
  }, [keys, turn]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** PDF 는 png 를 그대로 못 넣는다. 색 값으로 풀어서 넣는다 */
export async function pdfImage({ pic }: Loaded): Promise<PdfImage> {
  if (pic.ext === "jpg") return { w: pic.w, h: pic.h, jpg: pic.data };
  const { c, ctx } = pixels(await createImageBitmap(new Blob([pic.data as BlobPart])), 1680);
  const { data } = ctx.getImageData(0, 0, c.width, c.height);
  const rgb = new Uint8Array(c.width * c.height * 3);
  for (let i = 0, j = 0; i < data.length; i += 4) for (let k = 0; k < 3; k++) rgb[j++] = data[i + k];
  return { w: c.width, h: c.height, rgb };
}

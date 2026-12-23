"use client";

import { backFile } from "./deckArt";
import { later } from "./later";
import type { Picture } from "./pptx";
import type { Item } from "./slideLayout";
import { altOf } from "./tableSay";
import type { Slides } from "./useSlidePics";

const bytes = async (b: Blob) => new Uint8Array(await b.arrayBuffer());

/** 발표를 PPT 파일로. 만드는 코드는 누를 때만 받아 온다 */
export async function deckFile(of: Slides, info: { title: string; author: string }): Promise<Blob> {
  const { makePptx } = await later(import("./pptx"));
  const pages = await Promise.all(
    of.laid.map(async ({ slide, items }) => {
      const pics = new Map<Item, Picture>();
      for (const it of items) {
        const got = it.t === "pic" && of.pic(it);
        if (!got || it.t !== "pic") continue;
        pics.set(it, { data: await bytes(got.blob), ext: it.pic.t === "chart" ? "png" : "jpg", alt: it.pic.t === "chart" ? altOf(it.pic.data, it.pic.kind, it.pic.title) : it.pic.title || it.pic.name });
      }
      return { slide, items, pics };
    }),
  );
  const back = of.theme.art ? await backFile(of.theme) : null;
  return makePptx(pages, of.theme, back && { data: await bytes(back.blob), ext: back.ext }, info);
}

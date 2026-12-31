"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { chartPng } from "./chartDraw";
import type { Slide } from "./deck";
import { drawBack } from "./deckArt";
import { layoutOf, themeOf, type Item, type LaidOut, type Theme } from "./slideLayout";
import type { ThemeId } from "./deck";
import { openPhoto } from "./usePics";

export type SlidePicture = { url: string; blob: Blob; w: number; h: number };
type PicItem = Extract<Item, { t: "pic" }>;
export type Laid = LaidOut & { slide: Slide; n: number; total: number };

const keyOf = (it: PicItem, theme: Theme) => (it.pic.t === "chart" ? JSON.stringify([theme.id, it.pic.kind, it.pic.data, Math.round(it.w), Math.round(it.h)]) : `사진 ${it.pic.name}`);

const backs = new Map<ThemeId, Promise<string>>();
/** 바탕 그림. 한 번만 그린다 */
export function useBack(theme: Theme): string {
  const [url, setUrl] = useState("");
  useEffect(() => {
    let live = true;
    setUrl("");
    if (!theme.art) return;
    if (!backs.has(theme.id))
      backs.set(theme.id, new Promise((ok) => {
        const el = document.createElement("canvas");
        [el.width, el.height] = [1920, 1080];
        drawBack(el.getContext("2d")!, theme, 1920, 1080);
        el.toBlob((b) => ok(b ? URL.createObjectURL(b) : ""), "image/jpeg", 0.92);
      }));
    void backs.get(theme.id)!.then((u) => live && setUrl(u));
    return () => {
      live = false;
    };
  }, [theme]);
  return url;
}

/** 모든 장의 모양과 거기 들어갈 그래프, 사진. undefined: 아직 여는 중, null: 자료실에 없음 */
export function useSlides(slides: Slide[], themeId: ThemeId, made: boolean, photoUrl: (name: string) => string) {
  const theme = themeOf(themeId);
  const back = useBack(theme);
  const cache = useRef(new Map<string, SlidePicture | null>());
  const [turn, setTurn] = useState(0);
  const laid = useMemo<Laid[]>(
    () => slides.map((slide, n) => ({ slide, n, total: slides.length, ...layoutOf(slide, { n, total: slides.length, theme, made, sizeOf: (name) => cache.current.get(`사진 ${name}`) ?? undefined }) })),
    [slides, theme, made, turn], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const wanted = laid.flatMap((l) => l.items.filter((i): i is PicItem => i.t === "pic"));
  const keys = wanted.map((i) => keyOf(i, theme)).join("\n");
  useEffect(() => {
    let live = true;
    void (async () => {
      for (const it of wanted) {
        const key = keyOf(it, theme);
        if (cache.current.has(key)) continue;
        const { pic } = it;
        const got = await (pic.t === "photo" ? openPhoto(photoUrl(pic.name)) : chartPng(pic.data, pic.kind, it.w, it.h, theme.chart, 2, it.zoom).then((blob) => ({ blob, w: it.w, h: it.h }))).catch(() => null);
        if (!live) return;
        cache.current.set(key, got && { ...got, url: URL.createObjectURL(got.blob) });
        setTurn((n) => n + 1);
      }
    })();
    return () => {
      live = false;
    };
  }, [keys, theme]); // eslint-disable-line react-hooks/exhaustive-deps
  return useMemo(() => {
    const pic = (it: Item) => (it.t === "pic" ? cache.current.get(keyOf(it, theme)) : null);
    const lost = [...new Set(wanted.filter((i) => i.pic.t === "photo" && pic(i) === null).map((i) => (i.pic.t === "photo" ? i.pic.name : "")))];
    return { laid, theme, back, pic, lost, ready: wanted.every((i) => pic(i) !== undefined) };
  }, [laid, theme, back, keys]); // eslint-disable-line react-hooks/exhaustive-deps
}
export type Slides = ReturnType<typeof useSlides>;

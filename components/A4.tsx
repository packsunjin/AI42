"use client";

import "@fontsource/nanum-myeongjo/400.css";
import { memo, useLayoutEffect, useRef, useState } from "react";
import { A4 as SIZE, type Look, type LookId, type Page } from "@/lib/pages";
import type { PaperBlock } from "@/lib/paper";

/** A4 쪽들. 595 × 842 크기로 놓고 화면 폭에 맞춰 통째로 줄이거나 늘린다. PDF 와 줄바꿈까지 같다 */
export default function A4({ pages, looks, dotum, url }: { pages: Page[]; looks: Record<LookId, Look>; dotum: boolean; url: (b: PaperBlock) => string | undefined }) {
  const box = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(0); // 0: 아직 폭을 모른다. 그동안은 글을 숨겨서 큰 채로 잘려 보이지 않게
  useLayoutEffect(() => {
    const el = box.current!;
    setK(el.clientWidth / SIZE.w);
    const ro = new ResizeObserver(([e]) => setK(e.contentRect.width / SIZE.w));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div className={`a4s${dotum ? " a4-dotum" : ""}`} ref={box}>
      {pages.map((p, i) => (
        <Sheet key={i} page={p} looks={looks} k={k} url={url} />
      ))}
    </div>
  );
}

const Sheet = memo(function Sheet({ page, looks, k, url }: { page: Page; looks: Record<LookId, Look>; k: number; url: (b: PaperBlock) => string | undefined }) {
  return (
    <section className="a4" aria-label={page.no ? `${page.no}쪽` : "표지"}>
      <div style={{ width: SIZE.w, height: SIZE.h, transform: `scale(${k || 1})`, visibility: k ? undefined : "hidden" }}>
        {page.items.map((it, i) => {
          if (it.t === "box") return <i key={i} className={it.fill ? "a4-head" : ""} style={{ left: it.x - 0.3, top: it.y - 0.3, width: it.w + 0.6, height: it.h + 0.6 }} />; // 옆 칸과 선이 겹치게
          if (it.t === "pic") {
            const src = url(it.block);
            // eslint-disable-next-line @next/next/no-img-element
            return src ? <img key={i} src={src} alt={it.alt} style={{ left: it.x, top: it.y, width: it.w, height: it.h }} /> : <i key={i} className="a4-wait" style={{ left: it.x, top: it.y, width: it.w, height: it.h }} />;
          }
          const l = looks[it.look];
          const line = l.size * l.line;
          return (
            <span key={i} className={l.gothic ? (l.bold ? "a4-g a4-b" : "a4-g") : undefined} style={{ left: it.x, top: it.y - 0.33 * l.size - line / 2, lineHeight: `${line}px`, fontSize: l.size, wordSpacing: it.gap || undefined }}>
              {it.text}
            </span>
          );
        })}
        {page.no > 0 && <span className="a4-g a4-no">- {page.no} -</span>}
      </div>
    </section>
  );
});

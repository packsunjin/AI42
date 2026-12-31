"use client";

import { useDeferredValue, useMemo, useState } from "react";
import A4 from "@/components/A4";
import SlideView from "@/components/SlideView";
import { deckOf, share, type ThemeId } from "@/lib/deck";
import { flowOf, looksOf, pagesOf, roughly } from "@/lib/pages";
import { COVER, paperOf, type Cover } from "@/lib/paper";
import { THEMES } from "@/lib/slideLayout";
import { useSlides } from "@/lib/useSlidePics";

const cover: Cover = { ...COVER, subject: "통합과학", team: "과학 1모둠", who: "김민수\n이지은" };
const looks = looksOf(cover);
const names = ["민수", "지은"];
const none = () => "";

/** 같은 글로 만든 완성본 첫 쪽과 발표 (문서의 "완성본", "발표"와 같은 코드) */
export default function Made({ text, title }: { text: string; title: string }) {
  const late = useDeferredValue(text);
  const paper = useMemo(() => paperOf(late, { kind: "report", title, cover }), [late, title]);
  const pages = useMemo(() => pagesOf(flowOf(paper, cover, () => undefined), looks, roughly(false)).slice(0, 1), [paper]);
  const slides = useMemo(() => share(deckOf(paper, { kind: "report", minutes: 3, subject: cover.subject, team: cover.team, names }), names), [paper]);
  const [theme, setTheme] = useState<ThemeId>("sky");
  const [at, setAt] = useState(-1); // 고르기 전에는 큰 숫자가 있는 장부터
  const of = useSlides(slides, theme, false, none);
  const big = of.laid[at] ?? of.laid.find((l) => l.slide.look === "big") ?? of.laid[0];
  return (
    <>
      <A4 pages={pages} looks={looks} dotum={false} url={none} />
      <div className="made-deck">
        {big && <SlideView of={of} laid={big} />}
        <div className="seg" role="radiogroup" aria-label="발표 바탕">
          {THEMES.map((t) => (
            <button key={t.id} type="button" role="radio" aria-checked={t.id === theme} onClick={() => setTheme(t.id)}>
              {t.name}
            </button>
          ))}
        </div>
        <div className="made-list">
          {of.laid.map((l, i) => (
            <button key={l.slide.id} type="button" aria-label={`${i + 1}장: ${l.slide.title}`} aria-current={l === big || undefined} onClick={() => setAt(i)}>
              <SlideView of={of} laid={l} />
            </button>
          ))}
        </div>
        {big && (
          <p className="made-say">
            <b>{big.slide.who || "할 말"}</b> {big.slide.script}
          </p>
        )}
      </div>
    </>
  );
}

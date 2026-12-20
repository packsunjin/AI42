"use client";

import { useEffect, useMemo, useState } from "react";
import CloudLayout from "d3-cloud";
import { keywords, sentencesWith } from "@/lib/keywords";

/**
 * 키워드 지도: 문서에 많이 나온 낱말일수록 크게. 누르면 그 낱말이 들어간 문장을 보여 주고 문서에서 찾아 준다.
 * AI 없이 브라우저에서 센다.
 */
const W = 320;
const H = 220;
type Placed = { text: string; size: number; x: number; y: number; n: number };

export default function KeywordMap({ text, onFind }: { text: string; onFind: (word: string) => void }) {
  const words = useMemo(() => keywords(text), [text]);
  const [placed, setPlaced] = useState<Placed[]>([]);
  const [pick, setPick] = useState<string | null>(null);
  const key = words.map((w) => w.word + w.n).join(",");

  useEffect(() => {
    if (!words.length) return setPlaced([]);
    const top = words[0].n;
    const min = words[words.length - 1].n;
    const size = (n: number) => (top === min ? 22 : 13 + Math.sqrt((n - min) / (top - min)) * 21);
    const layout = new CloudLayout().size([W, H]).overflow(false);
    const out: Placed[] = [];
    for (const w of words) {
      const sprite = layout.getSprite(w.word, {
        size: size(w.n),
        font: "Pretendard Variable, Pretendard, sans-serif",
        weight: 700,
        padding: 3,
        datum: w,
      });
      const p = sprite && layout.place(sprite);
      if (p) out.push({ text: w.word, n: w.n, size: Math.trunc(size(w.n)), x: p.x, y: p.y });
    }
    setPlaced(out);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const top = words[0]?.n ?? 1;
  const lines = pick ? sentencesWith(text, pick) : [];

  return (
    <section className="card">
      <div className="card-head">
        <h2>키워드 지도</h2>
        <small>많이 쓴 말일수록 크게</small>
      </div>
      {words.length < 3 ? (
        <p className="empty">문장을 몇 줄 쓰면 자주 나온 낱말이 여기에 모여요.</p>
      ) : (
        <>
          <svg viewBox={`${-W / 2} ${-H / 2} ${W} ${H}`} width="100%" role="img" aria-label="많이 나온 낱말">
            {placed.map((p) => {
              const strong = p.n / top;
              return (
                <text
                  key={p.text}
                  x={p.x}
                  y={p.y}
                  textAnchor="middle"
                  fontSize={p.size}
                  fontWeight={700}
                  style={{ cursor: "pointer", fontFamily: "var(--sans)", transition: "fill .15s" }}
                  fill={pick === p.text ? "var(--red)" : strong > 0.6 ? "var(--board)" : strong > 0.3 ? "#3f6b55" : "#8a9a91"}
                  onClick={() => {
                    setPick(pick === p.text ? null : p.text);
                    onFind(p.text);
                  }}
                >
                  <title>{`${p.text} ${p.n}번`}</title>
                  {p.text}
                </text>
              );
            })}
          </svg>
          <p className="muted" style={{ margin: "6px 0 0" }}>
            {words
              .slice(0, 5)
              .map((w) => `${w.word} ${w.n}번`)
              .join(", ")}
          </p>
          {pick && (
            <ul className="kw-lines">
              {lines.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

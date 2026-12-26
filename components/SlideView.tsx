"use client";

import { memo, type CSSProperties } from "react";
import { altOf } from "@/lib/tableSay";
import { H, W, type Item, type Theme } from "@/lib/slideLayout";
import type { Laid, Slides } from "@/lib/useSlidePics";

/** 1280 을 화면 폭으로 본 길이 */
const u = (n: number) => `calc(var(--u) * ${Math.round(n * 100) / 100})`;
const spot = (x: number, y: number, w: number, h: number): CSSProperties => ({ left: u(x), top: u(y), width: u(w), height: u(h) });

/** 발표 한 장. 폭에 맞춰 통째로 줄거나 는다 */
export default memo(function SlideView({ of, laid, live }: { of: Pick<Slides, "theme" | "back" | "pic">; laid: Laid; live?: boolean }) {
  const { theme, back } = of;
  const color = { ink: theme.ink, ink2: theme.ink2, accent: theme.accent };
  const stars = laid.items.filter((i) => i.t === "dot" || i.t === "line");
  return (
    <div className={`slide slide-${theme.id}${live ? " slide-live" : ""}`} data-look={laid.slide.look} style={{ backgroundColor: theme.bg, color: theme.ink, backgroundImage: back ? `url(${back})` : undefined }}>
      <div>
        {stars.length > 0 && <Stars items={stars} theme={theme} />}
        {laid.items.map((it, i) => {
          if (it.t === "text")
            return (
              <div
                key={i}
                className={`slide-text${it.dots ? " slide-dots" : ""}`}
                style={{ ...spot(it.x, it.y, it.w, it.h), fontSize: u(it.size), lineHeight: it.line, color: color[it.color], fontWeight: it.bold ? 750 : 500, textAlign: it.align, justifyContent: it.anchor === "mid" ? "center" : it.anchor === "bottom" ? "flex-end" : undefined, gap: it.gap ? u(it.gap) : undefined }}
              >
                {it.paras.map((runs, k) => (
                  <p key={k}>
                    {runs.map((r, j) => (
                      <span key={j} style={{ color: r.color && color[r.color], fontSize: r.size && r.size !== it.size ? u(r.size) : undefined, fontWeight: r.color === "accent" ? 750 : undefined, ...(it.mark && theme.mark ? { background: `linear-gradient(transparent 12%, ${theme.mark} 12% 92%, transparent 92%)`, boxDecorationBreak: "clone", WebkitBoxDecorationBreak: "clone" } : null) }}>
                        {r.text}
                      </span>
                    ))}
                  </p>
                ))}
              </div>
            );
          if (it.t === "table") {
            const w = it.cols.reduce((a, b) => a + b, 0);
            return (
              <table key={i} className="slide-table" style={{ left: u(it.x), top: u(it.y), width: u(w), fontSize: u(it.size) }}>
                <tbody>
                  {it.rows.map((r, y) => (
                    <tr key={y} style={{ height: u(it.rowH), borderBottom: y ? `${u(1)} solid color-mix(in srgb, ${theme.ink2} 35%, transparent)` : `${u(2.6)} solid ${theme.accent}` }}>
                      {r.map((c, x) => {
                        const Cell = y ? "td" : "th";
                        return (
                          <Cell key={x} style={{ width: `${(it.cols[x] / w) * 100}%`, textAlign: it.num[x] ? "center" : "left", padding: `0 ${u(it.size * 0.5)}` }}>
                            {c}
                          </Cell>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            );
          }
          if (it.t !== "pic") return null;
          const pic = of.pic(it);
          return pic ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={i} className={`slide-${it.pic.t}`} src={pic.url} alt={it.pic.t === "chart" ? altOf(it.pic.data, it.pic.kind, it.pic.title) : it.pic.title || it.pic.name} style={spot(it.x, it.y, it.w, it.h)} />
          ) : (
            <div key={i} className="slide-wait" style={spot(it.x, it.y, it.w, it.h)}>
              {pic === null && it.pic.t === "photo" ? `자료실에 "${it.pic.name}" 사진이 없어요` : ""}
            </div>
          );
        })}
      </div>
    </div>
  );
});

/** 별과 선. 어두운 바탕에서는 빛이 번진다 */
function Stars({ items, theme }: { items: Item[]; theme: Theme }) {
  let line = 0;
  const last = items.reduce((k, it, i) => (it.t === "dot" && it.on ? i : k), -1);
  return (
    <svg className="slide-stars" viewBox={`0 0 ${W} ${H}`} aria-hidden>
      {items.map((it, i) => {
        if (it.t === "line")
          return <line key={i} x1={it.x1} y1={it.y1} x2={it.x2} y2={it.y2} pathLength={1} stroke={it.on ? theme.accent : theme.ink2} strokeOpacity={it.on ? 0.8 : 0.25} strokeWidth={it.w} strokeLinecap="round" className={it.on ? "on" : undefined} style={{ animationDelay: `${0.25 + line++ * 0.12}s` }} />;
        if (it.t !== "dot") return null;
        return (
          <g key={i} className={i === last ? "new" : undefined} style={{ transformOrigin: `${it.x}px ${it.y}px` }}>
            {it.on && theme.dark && (
              <>
                <circle cx={it.x} cy={it.y} r={it.r * 3.6} fill={theme.accent} opacity={0.12} />
                <circle cx={it.x} cy={it.y} r={it.r * 2} fill={theme.accent} opacity={0.25} />
              </>
            )}
            <circle cx={it.x} cy={it.y} r={it.r} fill={it.on ? (theme.dark ? theme.ink : theme.accent) : theme.ink2} opacity={it.on ? 1 : 0.45} />
          </g>
        );
      })}
    </svg>
  );
}

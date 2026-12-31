import { SKY, type Sky } from "@/lib/careerSky";

const GOLD = "#ffd84d";
const MID = SKY / 2;

/** 두 별 사이를 살짝 휜 선으로 */
function arc(a: { x: number; y: number }, b: { x: number; y: number }) {
  const cx = (a.x + b.x) / 2 - (b.y - a.y) * 0.18;
  const cy = (a.y + b.y) / 2 + (b.x - a.x) * 0.18;
  return `M${a.x} ${a.y}Q${cx.toFixed(0)} ${cy.toFixed(0)} ${b.x} ${b.y}`;
}

const short = (s: string, n = 12) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

/** 진로 별자리 그림. 별(보고서)을 누르면 그 보고서로 */
export default function CareerSky({ sky }: { sky: Sky }) {
  const at = new Map(sky.reports.map((r) => [r.id, r]));
  const name = sky.careers.join(", ") || "진로";
  return (
    <svg className="sky-map" viewBox={`0 0 ${SKY} ${SKY}`} role="img" aria-label={`${name} 진로 별자리`}>
      <defs>
        <radialGradient id="sky-glow">
          <stop offset="0" stopColor={GOLD} stopOpacity="0.55" />
          <stop offset="1" stopColor={GOLD} stopOpacity="0" />
        </radialGradient>
      </defs>
      {sky.links.map((l) => {
        const a = at.get(l.a);
        const b = at.get(l.b);
        if (!a || !b) return null;
        return (
          <path key={`${l.a}-${l.b}`} className={l.follow ? "sky-link sky-follow" : "sky-link"} d={arc(a, b)} data-a={l.a} data-b={l.b}>
            <title>{`${a.title} · ${b.title}: ${l.words.join(", ")}${l.follow ? " (후속 탐구)" : ""}`}</title>
          </path>
        );
      })}
      {sky.reports
        .filter((r) => r.career)
        .map((r) => (
          <line key={`c${r.id}`} className="sky-career" x1={MID} y1={MID} x2={r.x} y2={r.y} />
        ))}
      {sky.reports.map((r) => (
        <a key={r.id} href={`/docs/${r.id}`} className={r.career ? "sky-r is-career" : "sky-r"} data-id={r.id} aria-label={`${r.title} 보고서`}>
          <title>{`${r.title} (${r.team}, ${r.day})`}</title>
          {r.stars.map((s) => (
            <line key={`l${s.word}`} x1={r.x} y1={r.y} x2={s.x} y2={s.y} stroke={r.c} className="sky-con" />
          ))}
          <circle cx={r.x} cy={r.y} r="40" className="sky-hit" />
          {r.stars.map((s) => (
            <g key={s.word}>
              <circle cx={s.x} cy={s.y} r={s.r} fill={s.goal ? GOLD : r.c} className="sky-star" />
              <text x={s.x} y={s.y - s.r - 5} className={s.shared ? "sky-word is-shared" : "sky-word"}>
                {s.word}
              </text>
            </g>
          ))}
          <circle cx={r.x} cy={r.y} r="7" fill={r.c} className="sky-core" />
          <text x={r.x} y={r.y + 26} className="sky-title">
            {short(r.title)}
          </text>
        </a>
      ))}
      <circle cx={MID} cy={MID} r="70" fill="url(#sky-glow)" />
      {sky.careers.length ? (
        <g className="sky-goal">
          <circle cx={MID} cy={MID} r="13" fill={GOLD} />
          <text x={MID} y={MID + 40}>
            {short(name, 16)}
          </text>
        </g>
      ) : (
        <a href="/settings" className="sky-goal" aria-label="설정에서 진로 적기">
          <circle cx={MID} cy={MID} r="13" fill={GOLD} opacity="0.5" />
          <text x={MID} y={MID + 40}>
            진로 적기
          </text>
        </a>
      )}
    </svg>
  );
}

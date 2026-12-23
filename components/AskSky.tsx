import { placeSky, skyFor } from "@/lib/stars";

/** 말할 수 있는 질문만큼 별이 켜지고, 다 말할 수 있으면 별자리가 이어진다 */
export default function AskSky({ n, of }: { n: number; of: number }) {
  const sky = skyFor(of);
  const stars = placeSky(sky, 30, 36, 440, 148);
  const lit = n >= of ? stars.length : Math.min(stars.length - 1, Math.ceil((n * stars.length) / of));
  return (
    <div className="ask-sky">
      <div>
        <b>
          {n}
          <small> / {of}</small>
        </b>
        <p>{n >= of ? `다 말할 수 있어요. ${sky.name} 완성!` : n ? "개를 말할 수 있어요" : "말할 수 있는 질문마다 별이 켜져요"}</p>
      </div>
      <svg viewBox="0 0 500 220" aria-hidden>
        {sky.lines.map(([a, b], i) => (
          <line key={i} className={a < lit && b < lit ? "on" : ""} x1={stars[a].x} y1={stars[a].y} x2={stars[b].x} y2={stars[b].y} pathLength={1} />
        ))}
        {stars.map((s, i) => (
          <g key={i} transform={`translate(${s.x} ${s.y}) scale(${1.5 - s.mag * 0.17})`}>
            {i < lit ? <path d="M0-15 1.8-1.8 15 0 1.8 1.8 0 15-1.8 1.8-15 0-1.8-1.8Z" /> : <circle r="3.4" />}
          </g>
        ))}
      </svg>
    </div>
  );
}

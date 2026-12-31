import type { Progress } from "@/lib/next";

/** 문서가 어디까지 됐는지 한 줄로: 채운 칸마다 별 하나 */
export default function Stars({ is }: { is: Progress }) {
  const say = [is.of && `칸 ${is.of}개 가운데 ${is.n}개 채움`, is.blank ? "" : is.gaps ? `빈 곳 ${is.gaps}개` : "빈 곳 없음"].filter(Boolean).join(", ");
  return (
    <span className="stars">
      {is.of > 0 && (
        <svg viewBox={`0 0 ${is.of * 16} 16`} width={is.of * 16} height={16} aria-hidden>
          {Array.from({ length: is.of }, (_, i) =>
            i < is.n ? <path key={i} transform={`translate(${i * 16 + 8} 8) scale(.5)`} d="M0-15 1.8-1.8 15 0 1.8 1.8 0 15-1.8 1.8-15 0-1.8-1.8Z" /> : <circle key={i} cx={i * 16 + 8} cy={8} r={1.8} />,
          )}
        </svg>
      )}
      <small>{say}</small>
    </span>
  );
}

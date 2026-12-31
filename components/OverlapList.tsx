import type { Angle } from "@/lib/overlapWords";

/** 비슷한 주제 제목과 다르게 갈 길 (문서 화면 창, 주제 찾기에서 같이 씀) */
export default function OverlapList({ items, angles }: { items: { title: string; words: string[] }[]; angles: Angle[] }) {
  return (
    <div className="overlap">
      <h3>우리 반 비슷한 주제 {items.length}개</h3>
      <ul className="ui-list">
        {items.map((x) => (
          <li key={x.title} className="ui-row">
            <span className="ui-row-main">
              <span className="ui-row-title">{x.title}</span>
              {x.words.length > 0 && <span className="ui-row-meta">겹치는 말: {x.words.join(", ")}</span>}
            </span>
          </li>
        ))}
      </ul>
      <h3>이렇게 다르게</h3>
      <ul className="ui-list">
        {angles.map((a) => (
          <li key={a.kind} className="ui-row" data-angle={a.kind}>
            <span className="ui-row-main">
              <span className="ui-row-title">{a.label}</span>
              <span className="ui-row-meta">{a.text}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

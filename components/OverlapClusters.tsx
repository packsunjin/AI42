import Link from "next/link";
import { classClusters } from "@/lib/overlap";

/** 선생님 수업 화면: 주제가 겹치는 모둠 묶음 */
export default function OverlapClusters({ classId }: { classId: number }) {
  const groups = classClusters(classId);
  if (!groups.length) return null;
  return (
    <section className="ui-sheet" id="overlap">
      <div className="ui-sheet-head">
        <h2>
          주제 겹침<span className="ui-num">{groups.length}</span>
        </h2>
      </div>
      <ul className="ui-list">
        {groups.map((g, i) => (
          <li key={i} className="ui-row">
            <span className="ui-row-main">
              <span className="ui-row-title">{g.words.length ? g.words.join(", ") : "비슷한 주제"}</span>
              <span className="ui-row-meta">
                {g.docs.map((d, k) => (
                  <span key={d.docId}>
                    {k > 0 && ", "}
                    {d.team}: <Link href={`/docs/${d.docId}`}>{d.title}</Link>
                  </span>
                ))}
              </span>
            </span>
            <span className="ui-row-end">
              <span className="ui-pill is-hl">{new Set(g.docs.map((d) => d.teamId)).size}모둠</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

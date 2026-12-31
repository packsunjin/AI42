import Link from "next/link";
import { notFound } from "next/navigation";
import { diffWordsWithSpace } from "diff";
import { requireUser } from "@/lib/auth";
import { roleIn } from "@/lib/teams";
import { docText, getDoc } from "@/lib/docs";
import { changedSpots, dayLabel, listSubmissions, submissionText } from "@/lib/submission";
import Avatar from "@/components/Avatar";
import OutputBar from "@/components/OutputBar";
import SubmitButton from "@/components/SubmitButton";
import Time from "@/components/Time";

export const dynamic = "force-dynamic";

/** 제출본: 낸 때의 글. 지금 글과 비교하면 낸 뒤에 고친 곳이 보인다 */
export default async function SubmittedPage({
  params,
  searchParams,
}: {
  params: Promise<{ docId: string }>;
  searchParams: Promise<{ s?: string; show?: string }>;
}) {
  const { docId } = await params;
  const user = await requireUser(`/docs/${docId}/submitted`);
  const doc = getDoc(Number(docId));
  const role = doc ? roleIn(doc.team_id, user.id) : null;
  if (!doc || !role) notFound();
  const teacher = role === "teacher";
  const list = listSubmissions(doc.id);
  const sp = await searchParams;
  const sel = list.find((x) => x.id === Number(sp.s)) ?? list[0];
  const diffOn = sp.show === "diff";
  const text = sel ? submissionText(doc.id, sel.id) : null;
  const now = docText(doc.id);
  const parts = text !== null && diffOn && text !== now ? diffWordsWithSpace(text, now) : [];
  const spots = text !== null ? changedSpots(text, now) : 0;
  const href = (id: number, show = sp.show) => `?s=${id}${show ? `&show=${show}` : ""}`;

  return (
    <main data-full className="out-page">
      <OutputBar back={`/docs/${doc.id}`} backLabel={doc.title} title={`${doc.title} 제출본`}>
        {!teacher && <SubmitButton docId={doc.id} done={list.length > 0} />}
      </OutputBar>
      <div className="ui-page is-wide">
        {!sel || text === null ? (
          <section className="ui-sheet">
            <p className="ui-empty">아직 낸 적이 없어요.</p>
          </section>
        ) : (
          <div className="history-layout">
            <aside>
              <section className="ui-sheet">
                <div className="ui-sheet-head">
                  <h2>
                    낸 기록<span className="ui-num">{list.length}</span>
                  </h2>
                </div>
                <ol className="ui-list version-line">
                  {list.map((x, i) => (
                    <li key={x.id}>
                      <Link href={href(x.id)} className="ui-row" aria-current={x.id === sel.id ? "true" : undefined}>
                        {x.name ? <Avatar name={x.name} /> : <span className="avatar" aria-hidden />}
                        <span className="ui-row-main">
                          <span className="ui-row-title">{dayLabel(x.created_at)} 제출본</span>
                          <span className="ui-row-meta">
                            <Time value={x.created_at} />, {x.name ? `${x.name}, ` : ""}
                            {x.chars}자
                          </span>
                        </span>
                        {i === 0 && <span className="ui-pill badge">마지막</span>}
                      </Link>
                    </li>
                  ))}
                </ol>
              </section>
            </aside>

            <section className="ui-sheet history-view">
              <div className="history-bar">
                <div className="seg" role="group" aria-label="보기">
                  <Link href={href(sel.id, "")} aria-pressed={!diffOn}>
                    낸 글
                  </Link>
                  <Link href={href(sel.id, "diff")} aria-pressed={diffOn}>
                    지금과 비교
                  </Link>
                </div>
                {spots === 0 ? <span className="ui-pill is-ok">낸 뒤 고친 곳 없음</span> : <span className="ui-pill is-hl">제출 뒤 고친 곳 {spots}곳</span>}
                <span className="spacer" />
                <span className="ui-meta">
                  {text.length}자, 지금 {now.length}자
                </span>
              </div>
              <div className="history-text">
                {diffOn && parts.length
                  ? parts.map((p, i) => (p.added ? <ins key={i}>{p.value}</ins> : p.removed ? <del key={i}>{p.value}</del> : <span key={i}>{p.value}</span>))
                  : text}
              </div>
            </section>
          </div>
        )}
      </div>
    </main>
  );
}

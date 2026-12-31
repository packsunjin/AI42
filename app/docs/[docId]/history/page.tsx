import Link from "next/link";
import { notFound } from "next/navigation";
import { diffWordsWithSpace } from "diff";
import { requireUser } from "@/lib/auth";
import { roleIn } from "@/lib/teams";
import { docText, getDoc, listVersions, versionText } from "@/lib/docs";
import { restoreDoc, saveVersionNow } from "@/app/actions";
import ActionForm from "@/components/ActionForm";
import Avatar from "@/components/Avatar";
import ConfirmSubmit from "@/components/ConfirmSubmit";
import OutputBar from "@/components/OutputBar";
import Time from "@/components/Time";

export const dynamic = "force-dynamic";

export default async function HistoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ docId: string }>;
  searchParams: Promise<{ v?: string; show?: string }>;
}) {
  const user = await requireUser();
  const doc = getDoc(Number((await params).docId));
  const role = doc ? roleIn(doc.team_id, user.id) : null;
  if (!doc || !role) notFound();
  const teacher = role === "teacher";
  const versions = listVersions(doc.id);
  const sp = await searchParams;
  const v = Number(sp.v) || versions[0]?.id;
  const plain = sp.show === "text";
  const text = v ? versionText(doc.id, v) : null;
  const now = docText(doc.id);
  // 이때 글 → 지금 글: 지금까지 더해진 말(초록)과 빠진 말(빨강)
  const parts = text !== null && !plain ? diffWordsWithSpace(text, now) : [];
  const added = parts.filter((p) => p.added).reduce((n, p) => n + p.value.replace(/\s/g, "").length, 0);
  const removed = parts.filter((p) => p.removed).reduce((n, p) => n + p.value.replace(/\s/g, "").length, 0);
  const href = (id: number, show = sp.show) => `?v=${id}${show ? `&show=${show}` : ""}`;

  return (
    <main data-full className="out-page">
      <OutputBar back={`/docs/${doc.id}`} backLabel={doc.title} title="버전 기록">
        {!teacher && text !== null && v && text !== now && (
          <form action={restoreDoc.bind(null, doc.id, v)}>
            <ConfirmSubmit label="이 버전으로 되돌리기" question="지금 글을 이 버전으로 바꿀까요? 지금 글도 기록에 남아요." className="btn-primary" />
          </form>
        )}
      </OutputBar>
      <div className="ui-page is-wide">
        <div className="history-layout">
          <aside>
            <section className="ui-sheet">
              <div className="ui-sheet-head">
                <h2>
                  기록<span className="ui-num">{versions.length}</span>
                </h2>
              </div>
              {!teacher && <ActionForm action={saveVersionNow.bind(null, doc.id)} submit="지금 글 저장" inline fields={[{ name: "label", label: "버전 이름", placeholder: "예: 중간 발표 전" }]} />}
              {versions.length === 0 ? (
                <p className="ui-empty">기록이 없어요.</p>
              ) : (
                <ol className="ui-list version-line">
                  {versions.map((x) => (
                    <li key={x.id}>
                      <Link href={href(x.id)} className="ui-row" aria-current={x.id === v ? "true" : undefined}>
                        {x.user_name ? <Avatar name={x.user_name} /> : <span className="avatar" aria-hidden />}
                        <span className="ui-row-main">
                          <span className="ui-row-title">
                            <Time value={x.created_at} />
                          </span>
                          <span className="ui-row-meta">
                            {x.user_name ? `${x.user_name}, ` : ""}
                            {x.chars}자
                          </span>
                        </span>
                        {x.label && <span className="ui-pill badge">{x.label}</span>}
                      </Link>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </aside>

          <section className="ui-sheet history-view">
            {text === null || !v ? (
              <p className="ui-empty">기록이 없어요.</p>
            ) : (
              <>
                <div className="history-bar">
                  <div className="seg" role="group" aria-label="보기">
                    <Link href={href(v, "")} aria-pressed={!plain}>
                      지금과 비교
                    </Link>
                    <Link href={href(v, "text")} aria-pressed={plain}>
                      이때 글만
                    </Link>
                  </div>
                  {text === now ? (
                    <span className="ui-pill">지금 글과 같음</span>
                  ) : (
                    !plain && (
                      <span className="diff-sum">
                        <ins>+{added}자</ins> <del>-{removed}자</del>
                      </span>
                    )
                  )}
                  <span className="spacer" />
                  <span className="ui-meta">
                    {text.length}자, 지금 {now.length}자
                  </span>
                </div>
                <div className="history-text">
                  {plain || text === now
                    ? text
                    : parts.map((p, i) =>
                        p.added ? <ins key={i}>{p.value}</ins> : p.removed ? <del key={i}>{p.value}</del> : <span key={i}>{p.value}</span>,
                      )}
                </div>
              </>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}

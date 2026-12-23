import Link from "next/link";
import { notFound } from "next/navigation";
import { diffWordsWithSpace } from "diff";
import { History, Save } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { roleIn } from "@/lib/teams";
import { docText, getDoc, listVersions, versionText } from "@/lib/docs";
import { restoreDoc, saveVersionNow } from "@/app/actions";
import ActionForm from "@/components/ActionForm";
import Avatar from "@/components/Avatar";
import ConfirmSubmit from "@/components/ConfirmSubmit";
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
    <main>
      <Link href={`/docs/${doc.id}`} className="crumb">
        {doc.title}
      </Link>
      <div className="page-head">
        <div>
          <h1>버전 기록</h1>
          <p>쓰는 동안 10분마다 저절로 남아요. 되돌려도 지금 글이 먼저 남으니 다시 되돌릴 수 있어요.</p>
        </div>
      </div>

      <div className="history-layout">
        <aside className="stack">
          {!teacher && (
            <section className="card">
              <h2 className="h-icon">
                <Save size={16} aria-hidden /> 지금 글 저장
              </h2>
              <ActionForm
                action={saveVersionNow.bind(null, doc.id)}
                submit="지금 글 저장"
                fields={[{ name: "label", label: "이름 (예: 중간 발표 전)" }]}
              />
            </section>
          )}
          <section className="card">
            <h2 className="h-icon">
              <History size={16} aria-hidden /> 기록 {versions.length}개
            </h2>
            {versions.length === 0 ? (
              <p className="empty">아직 기록이 없어요. 글을 쓰면 남아요.</p>
            ) : (
              <ol className="version-line">
                {versions.map((x) => (
                  <li key={x.id} className={x.id === v ? "on" : undefined}>
                    <Link href={href(x.id)} aria-current={x.id === v ? "true" : undefined}>
                      {x.user_name ? <Avatar name={x.user_name} /> : <span className="avatar" aria-hidden />}
                      <span className="grow">
                        <b>
                          <Time value={x.created_at} />
                        </b>
                        {x.label && <span className="badge">{x.label}</span>}
                        <small>
                          {x.user_name ?? ""} · {x.chars}자
                        </small>
                      </span>
                    </Link>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </aside>

        <section className="card history-view">
          {text === null || !v ? (
            <p className="empty">왼쪽에서 기록을 고르세요.</p>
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
                {!plain && text !== now && (
                  <span className="diff-sum">
                    그 뒤로 <ins>+{added}자</ins> <del>-{removed}자</del>
                  </span>
                )}
                <span className="spacer" />
                <small className="muted">
                  {text.length}자 (지금 {now.length}자)
                </small>
                {!teacher && text !== now && (
                  <form action={restoreDoc.bind(null, doc.id, v)}>
                    <ConfirmSubmit label="이 버전으로 되돌리기" question="지금 글을 이 버전으로 바꿀까요? 지금 글도 기록에 남아요." className="btn-sm btn-quiet" />
                  </form>
                )}
              </div>
              {text === now && <p className="banner">지금 글과 같아요.</p>}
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
    </main>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { roleIn } from "@/lib/teams";
import { docText, getDoc, listVersions, versionText } from "@/lib/docs";
import { restoreDoc, saveVersionNow } from "@/app/actions";
import ActionForm from "@/components/ActionForm";
import ConfirmSubmit from "@/components/ConfirmSubmit";
import Time from "@/components/Time";

export const dynamic = "force-dynamic";

export default async function HistoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ docId: string }>;
  searchParams: Promise<{ v?: string }>;
}) {
  const user = await requireUser();
  const doc = getDoc(Number((await params).docId));
  const role = doc ? roleIn(doc.team_id, user.id) : null;
  if (!doc || !role) notFound();
  const teacher = role === "teacher";
  const versions = listVersions(doc.id);
  const v = Number((await searchParams).v) || versions[0]?.id;
  const text = v ? versionText(doc.id, v) : null;
  const now = docText(doc.id);

  return (
    <main>
      <Link href={`/docs/${doc.id}`} className="crumb">
        {doc.title}(으)로 돌아가기
      </Link>
      <div className="page-head">
        <div>
          <h1>버전 기록</h1>
          <p>쓰는 동안 10분마다 저절로 남아요. 되돌려도 지금 글이 먼저 남으니 다시 되돌릴 수 있어요.</p>
        </div>
      </div>
      {!teacher && (
        <section className="card">
          <ActionForm
            action={saveVersionNow.bind(null, doc.id)}
            submit="지금 글 저장"
            inline
            fields={[{ name: "label", label: "이름 (예: 중간 발표 전)" }]}
          />
        </section>
      )}
      <div className="workspace">
        <section className="card">
          <h2>기록 {versions.length}개</h2>
          {versions.length === 0 ? (
            <p className="empty">아직 기록이 없어요. 글을 쓰면 남아요.</p>
          ) : (
            <ul className="list">
              {versions.map((x) => (
                <li key={x.id}>
                  <span className="grow">
                    <Link href={`?v=${x.id}`} aria-current={x.id === v ? "true" : undefined}>
                      {x.id === v ? <b><Time value={x.created_at} /></b> : <Time value={x.created_at} />}
                    </Link>{" "}
                    {x.label && <span className="badge">{x.label}</span>} <small>{x.user_name ?? ""} · {x.chars}자</small>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <aside className="card">
          {text === null ? (
            <p className="empty">왼쪽에서 기록을 고르세요.</p>
          ) : (
            <>
              <div className="card-head">
                <h2>이때 글</h2>
                <small>
                  {text.length}자 (지금 {now.length}자)
                </small>
              </div>
              {!teacher && text !== now && (
                <form action={restoreDoc.bind(null, doc.id, v!)} style={{ marginBottom: 12 }}>
                  <ConfirmSubmit label="이 버전으로 되돌리기" question="지금 글을 이 버전으로 바꿀까요? 지금 글도 기록에 남아요." />
                </form>
              )}
              {text === now && <p className="muted">지금 글과 같아요.</p>}
              <pre className="history-text">{text}</pre>
            </>
          )}
        </aside>
      </div>
    </main>
  );
}

import Link from "next/link";

export default async function PayFail({
  searchParams,
}: {
  searchParams: Promise<{ message?: string; team?: string; code?: string }>;
}) {
  const { message, code, team: raw = "" } = await searchParams;
  const team = /^\d+$/.test(raw) ? raw : "";
  const canceled = code === "PAY_PROCESS_CANCELED" || code === "USER_CANCEL";
  return (
    <main className="ui-page is-narrow pay">
      <h1>{canceled ? "결제를 취소했어요" : "결제하지 못했어요"}</h1>
      {!canceled && <p role="alert">{message ?? "결제 중에 문제가 생겼어요."}</p>}
      <p className="ui-meta">청구되지 않았어요.{!canceled && " 다른 카드로 다시 해 보세요."}</p>
      {team ? (
        <Link href={`/teams/${team}/pass`} className="btn btn-primary">
          다시 결제하기
        </Link>
      ) : (
        <Link href="/teams" className="btn">
          내 모둠
        </Link>
      )}
    </main>
  );
}

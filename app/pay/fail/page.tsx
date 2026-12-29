import Link from "next/link";

export default async function PayFail({
  searchParams,
}: {
  searchParams: Promise<{ message?: string; team?: string; code?: string }>;
}) {
  const { message, team, code } = await searchParams;
  const canceled = code === "PAY_PROCESS_CANCELED" || code === "USER_CANCEL";
  return (
    <main className="ui-page is-narrow pay">
      <h1>{canceled ? "결제를 취소했어요" : "결제하지 못했어요"}</h1>
      {!canceled && <p role="alert">{message ?? "결제 중에 문제가 생겼어요."}</p>}
      <p className="ui-meta">청구되지 않았어요.</p>
      {team && (
        <Link href={`/teams/${team}/pass`} className="btn">
          다시 결제하기
        </Link>
      )}
    </main>
  );
}

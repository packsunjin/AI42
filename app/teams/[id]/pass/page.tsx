import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getTeamFor, refCode, roleIn } from "@/lib/teams";
import { REF_DAYS, refundQuote, syncPending, teamOrders } from "@/lib/orders";
import RefundButton from "@/components/RefundButton";
import AutoReload from "@/components/AutoReload";
import CopyButton from "@/components/CopyButton";
import { get } from "@/lib/db";
import { LIMITS, PASS, passOf, serverAiEnabled } from "@/lib/plan";
import { isTestMode, payProblem, TOSS_CLIENT_KEY } from "@/lib/toss";
import PayButton from "@/components/PayButton";

export const dynamic = "force-dynamic";

const kst = (iso: string) => new Date(iso).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul" });

export default async function PassPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const team = getTeamFor(Number((await params).id), user.id);
  if (!team) notFound();
  await syncPending(team.id);
  const pass = passOf(team.id);
  const orders = teamOrders(team.id);
  const waiting = orders.some((o) => o.status === "pending");
  const problem = payProblem();
  const teacher = roleIn(team.id, user.id) === "teacher";
  const code = teacher ? "" : refCode(team.id);
  const referred = !!get("SELECT 1 FROM teams WHERE id = ? AND referred_by IS NOT NULL", team.id);

  return (
    <main className="narrow">
      <Link href={`/teams/${team.id}`} className="crumb">
        {team.name}
      </Link>
      <div className="page-head">
        <div>
          <h1>모둠 패스</h1>
          <p>한 명이 사면 모둠 전원이 {PASS.days}일 동안 씁니다. 자동 결제는 없어요.</p>
        </div>
      </div>

      {pass.active && (
        <p className="banner">
          이 모둠은 {kst(pass.expires_at!)}까지 모둠 패스를 쓰고 있어요. 지금 사면 그 뒤로 {PASS.days}일이 이어져요.
        </p>
      )}

      <section className="card pass-box">
        <div className="price">{PASS.price.toLocaleString()}원</div>
        <p className="muted">모둠 하나, {PASS.days}일 (한 학기). 모둠원이 5명이면 한 사람당 약 1,000원.</p>
        <table>
          <thead>
            <tr>
              <th></th>
              <th>무료</th>
              <th>모둠 패스</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>문서</td>
              <td>{LIMITS.free.docs}개</td>
              <td>제한 없음</td>
            </tr>
            <tr>
              <td>파일 한 개 크기</td>
              <td>{LIMITS.free.fileMB}MB</td>
              <td>{LIMITS.pass.fileMB}MB</td>
            </tr>
            <tr>
              <td>기여도 보고서 CSV·인쇄</td>
              <td>화면에서만</td>
              <td>내보내기</td>
            </tr>
            <tr>
              <td>선생님 초대 (읽기 전용)</td>
              <td>-</td>
              <td>가능</td>
            </tr>
            <tr>
              <td>발표 끝 장의 &quot;글자리로 만들었어요&quot;</td>
              <td>있음</td>
              <td>없음</td>
            </tr>
            {serverAiEnabled() && (
              <tr>
                <td>API 키 없이 쓰는 AI</td>
                <td>-</td>
                <td>하루 {LIMITS.pass.aiPerDay}번</td>
              </tr>
            )}
          </tbody>
        </table>
        <div style={{ marginTop: 18 }}>
          {teacher ? (
            <p className="muted">선생님은 결제할 수 없어요.</p>
          ) : waiting ? (
            <p role="status">
              앞에 한 결제를 확인하고 있어요. 다시 결제하지 마세요. <AutoReload />
            </p>
          ) : problem ? (
            <p role="alert">{problem}</p>
          ) : (
            <PayButton
              teamId={team.id}
              clientKey={TOSS_CLIENT_KEY}
              label={`${PASS.price.toLocaleString()}원 결제하기`}
              refable={!referred}
            />
          )}
        </div>
        {isTestMode() && (
          <p className="muted" style={{ marginTop: 12 }}>
            지금은 테스트 결제예요. 카드 정보를 넣어도 실제로 돈이 나가지 않아요.
          </p>
        )}
        {code && (
          <p style={{ marginTop: 12 }}>
            <span className="muted" style={{ display: "block", marginBottom: 6 }}>
              우리 모둠 추천 코드: 다른 모둠이 이 코드를 넣고 패스를 사면 두 모둠 다 {REF_DAYS}일을 더 받아요.
            </span>
            <span className="row">
              <code>{code}</code> <CopyButton text={code} />
            </span>
          </p>
        )}
        <p className="muted" style={{ marginTop: 12 }}>
          결제 전에 <Link href="/refund">환불 규정</Link>과 <Link href="/terms">이용약관</Link>을 확인해 주세요.
        </p>
      </section>

      {orders.length > 0 && (
        <section className="card" style={{ marginTop: 20 }}>
          <h2>결제 내역</h2>
          <ul className="list">
            {orders.map((o) => {
              const quote = o.user_id === user.id ? refundQuote(o) : null;
              return (
                <li key={o.id}>
                  <div className="grow">
                    <span className="title">
                      {o.amount.toLocaleString()}원 {o.status === "refunded" ? `(${o.refunded.toLocaleString()}원 환불됨)` : o.status === "pending" ? "(확인 중)" : ""}
                    </span>
                    <small>
                      {kst(o.created_at.replace(" ", "T") + "Z")}, {o.buyer}
                      {o.method && `, ${o.method}`}
                      {o.receipt && o.user_id === user.id && (
                        <>
                          {", "}
                          <a href={o.receipt} target="_blank" rel="noreferrer">
                            영수증
                          </a>
                        </>
                      )}
                    </small>
                  </div>
                  {quote && <RefundButton orderId={o.id} amount={quote.amount} full={quote.full} />}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </main>
  );
}

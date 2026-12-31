import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getTeamFor, refCode, roleIn } from "@/lib/teams";
import { checking, daysLeft, recentPaid, REF_DAYS, refundQuote, syncPending, teamOrders } from "@/lib/orders";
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
  const waiting = orders.some(checking);
  const recent = recentPaid(team.id);
  const left = pass.expires_at ? daysLeft(pass.expires_at) : 0;
  const problem = payProblem();
  const teacher = roleIn(team.id, user.id) === "teacher";
  const code = teacher ? "" : refCode(team.id);
  const referred = !!get("SELECT 1 FROM teams WHERE id = ? AND referred_by IS NOT NULL", team.id);
  const lastRefunded = orders[0]?.status === "refunded";
  const buyer = pass.active ? orders.find((o) => o.status === "paid") : undefined; // 지금 패스를 연 결제
  const paidBy = buyer && (buyer.user_id === user.id ? "이미" : `${buyer.buyer}님이 이미`);

  return (
    <div className="team-pass">
      {pass.active ? (
        <p className="ui-banner" id="pass-state">
          <span>
            {kst(pass.expires_at!)}까지 모둠 전원이 써요 ({left}일 남음)
          </span>
        </p>
      ) : (
        pass.expires_at && (
          <p className="ui-banner" id="pass-state">
            <span>
              {lastRefunded ? `${orders[0].user_id === user.id ? "환불해서" : `${orders[0].buyer}님이 환불해서`} 모둠 패스가 꺼졌어요.` : `${kst(pass.expires_at)}에 끝났어요.`} 다시 사면 오늘부터 {PASS.days}일
            </span>
          </p>
        )
      )}

      <section className="ui-sheet pass-box" aria-labelledby="pass-h">
        <div className="ui-sheet-head">
          <h2 id="pass-h">모둠 패스</h2>
        </div>
        <div className="price">{PASS.price.toLocaleString()}원</div>
        <p className="pass-who">한 명만 사면 모둠 전원이 {PASS.days}일 (한 학기) 써요.</p>
        <p className="ui-meta">자동 결제 없음. 네 명이면 한 명에 {(Math.ceil(PASS.price / 4 / 10) * 10).toLocaleString()}원 꼴</p>
        <div className="pass-table">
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
              <td>같이 쓰기, 점검, 발표 연습, 꼬리 질문</td>
              <td>됨</td>
              <td>됨</td>
            </tr>
            <tr>
              <td>보고서</td>
              <td>{LIMITS.free.docs}개</td>
              <td>제한 없음</td>
            </tr>
            <tr>
              <td>파일 크기</td>
              <td>{LIMITS.free.fileMB}MB</td>
              <td>{LIMITS.pass.fileMB}MB</td>
            </tr>
            <tr>
              <td>기여도 보고서 받기</td>
              <td>화면만</td>
              <td>엑셀, 인쇄</td>
            </tr>
            <tr>
              <td>선생님 초대</td>
              <td>-</td>
              <td>가능</td>
            </tr>
            <tr>
              <td>발표 끝 장 글자리 표시</td>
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
        </div>
        <div className="pass-pay">
          {teacher ? (
            <p className="ui-meta">선생님은 결제할 수 없어요.</p>
          ) : waiting ? (
            <p role="status">
              앞에 한 결제를 확인하고 있어요. 다시 결제하지 마세요. 끝나면 이 화면이 저절로 바뀌어요. <AutoReload />
            </p>
          ) : problem ? (
            <p role="alert">{problem}</p>
          ) : (
            <>
              {paidBy ? (
                <p role="status" className="pass-paid">
                  {paidBy} 결제했어요. 따로 결제하지 않아도 돼요.
                  <span className="ui-meta"> 기간을 {PASS.days}일 더 늘릴 때만 결제해요.</span>
                </p>
              ) : (
                recent && (
                  <p role="status" className="ui-meta">
                    {recent.user_id === user.id ? "이미" : `${recent.buyer}님이 이미`} 결제했어요. 겹쳐 사지 않았는지 확인해 주세요.
                  </p>
                )
              )}
              <PayButton
                teamId={team.id}
                clientKey={TOSS_CLIENT_KEY}
                label={`${PASS.price.toLocaleString()}원 결제하기`}
                refable={!referred}
                quiet={!!paidBy}
              />
            </>
          )}
        </div>
        {isTestMode() && (
          <p className="ui-meta pass-line">
            지금은 테스트 결제예요. 카드 정보를 넣어도 실제로 돈이 나가지 않아요.
          </p>
        )}
        {code && (
          <p className="row pass-line">
            <span className="ui-meta">추천 코드 (두 모둠 다 {REF_DAYS}일 더)</span>
            <code>{code}</code> <CopyButton text={code} />
          </p>
        )}
        <p className="ui-meta pass-line">
          <Link href="/refund">환불 규정</Link>, <Link href="/terms">이용약관</Link>
        </p>
      </section>

      {pass.active && !teacher && (
        <section className="ui-sheet" aria-labelledby="pass-use-h">
          <div className="ui-sheet-head">
            <h2 id="pass-use-h">지금 쓸 수 있어요</h2>
          </div>
          <ul className="ui-list pass-use">
            <li>
              <Link href={`/teams/${team.id}#docs`} className="ui-row">
                <span className="ui-row-main">
                  <span className="ui-row-title">보고서 제한 없이 만들기</span>
                  <span className="ui-row-meta">무료는 {LIMITS.free.docs}개까지</span>
                </span>
                <ChevronRight size={18} className="acc-chev" aria-hidden />
              </Link>
            </li>
            <li>
              <Link href={`/teams/${team.id}/manage#invite`} className="ui-row">
                <span className="ui-row-main">
                  <span className="ui-row-title">선생님 초대</span>
                  <span className="ui-row-meta">읽기와 댓글만</span>
                </span>
                <ChevronRight size={18} className="acc-chev" aria-hidden />
              </Link>
            </li>
            <li>
              <Link href={`/teams/${team.id}/contrib`} className="ui-row">
                <span className="ui-row-main">
                  <span className="ui-row-title">기여도 보고서 인쇄, CSV</span>
                  <span className="ui-row-meta">수행평가 낼 때</span>
                </span>
                <ChevronRight size={18} className="acc-chev" aria-hidden />
              </Link>
            </li>
            <li>
              <Link href={`/teams/${team.id}/files`} className="ui-row">
                <span className="ui-row-main">
                  <span className="ui-row-title">큰 파일 올리기</span>
                  <span className="ui-row-meta">{LIMITS.pass.fileMB}MB까지</span>
                </span>
                <ChevronRight size={18} className="acc-chev" aria-hidden />
              </Link>
            </li>
          </ul>
        </section>
      )}

      {orders.length > 0 && (
        <section className="ui-sheet">
          <div className="ui-sheet-head">
            <h2>결제 내역</h2>
          </div>
          <ul className="ui-list">
            {orders.map((o) => {
              const mine = o.user_id === user.id;
              const quote = refundQuote(o);
              return (
                <li key={o.id} className="ui-row">
                  <div className="ui-row-main">
                    <span className="ui-row-title">
                      {o.amount.toLocaleString()}원 {o.status === "refunded" ? `(${o.refunded.toLocaleString()}원 환불됨)` : o.status === "pending" ? (checking(o) ? "(확인 중)" : "(확인 안 됨)") : ""}
                    </span>
                    <span className="ui-row-meta">
                      {kst((o.paid_at ?? o.created_at).replace(" ", "T") + "Z")}, {o.buyer}
                      {o.method && `, ${o.method}`}
                      {quote && !mine && `, 환불은 ${o.buyer}님만`}
                      {o.receipt && mine && (
                        <>
                          {", "}
                          <a href={o.receipt} target="_blank" rel="noreferrer">
                            영수증
                          </a>
                        </>
                      )}
                    </span>
                  </div>
                  {quote && mine && <RefundButton orderId={o.id} amount={quote.amount} full={quote.full} />}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

import Link from "next/link";
import { ChevronDown, ChevronLeft, ChevronRight, LogOut } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { listTokens } from "@/lib/tokens";
import { listTeams } from "@/lib/teams";
import { calToken } from "@/lib/cal";
import { hasPass, PASS, passOf } from "@/lib/plan";
import ActionForm from "@/components/ActionForm";
import Avatar from "@/components/Avatar";
import CalLink from "@/components/CalLink";
import CareerForm from "@/components/CareerForm";
import ConfirmSubmit from "@/components/ConfirmSubmit";
import LearnSwitch from "@/components/LearnSwitch";
import MyNumber from "@/components/MyNumber";
import PushSwitch from "@/components/PushSwitch";
import Time from "@/components/Time";
import { DemoNote } from "@/components/Demo";
import { changePassword, logout, newToken, removeToken, renewCal, setSchool } from "../actions";
import { mySchool } from "@/lib/school";
import { removeMe, rename } from "../people";

export const dynamic = "force-dynamic";
export const metadata = { title: "설정 | 글자리" };

const PARTS = [
  ["general", "일반"],
  ["notify", "알림"],
  ["privacy", "개인정보"],
  ["ai", "AI 연결"],
  ["plan", "요금제"],
  ["account", "계정"],
] as const;
type Part = (typeof PARTS)[number][0];

/** 접었다 펴는 줄 (이름, 비밀번호, 탈퇴) */
function Fold({ id, label, children }: { id?: string; label: string; children: React.ReactNode }) {
  return (
    <details id={id} className="acc-fold">
      <summary>
        <span>{label}</span>
        <ChevronDown size={18} className="acc-chev" aria-hidden />
      </summary>
      {children}
    </details>
  );
}

/** 줄 하나짜리 링크 */
function Go({ href, label, meta }: { href: string; label: string; meta?: string }) {
  return (
    <li>
      <Link href={href} className="ui-row">
        <span className="ui-row-main">
          <span className="ui-row-title">{label}</span>
          {meta && <span className="ui-row-meta">{meta}</span>}
        </span>
        <ChevronRight size={18} className="acc-chev" aria-hidden />
      </Link>
    </li>
  );
}

/** 설정: 컴퓨터는 왼쪽 목록과 오른쪽 내용, 폰은 목록을 누르면 그 칸만 */
export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ s?: string }> }) {
  const user = await requireUser("/settings");
  const { s } = await searchParams;
  const pick = PARTS.find(([k]) => k === s)?.[0];
  const part: Part = pick ?? "general";
  const label = PARTS.find(([k]) => k === part)![1];

  return (
    <main className="ui-page set" data-pick={pick ? "" : undefined}>
      <div className="ui-head set-top">
        <h1>설정</h1>
      </div>
      <div className="set-grid">
        <nav className="set-nav" aria-label="설정">
          <ul>
            {PARTS.map(([k, name]) => (
              <li key={k}>
                <Link href={`/settings?s=${k}`} aria-current={k === part ? "page" : undefined}>
                  <span>{name}</span>
                  <ChevronRight size={18} className="acc-chev" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="set-pane">
          <div className="ui-head set-head">
            <Link href="/settings" className="ui-back set-back" aria-label="설정">
              <ChevronLeft size={22} aria-hidden />
            </Link>
            <h2>{label}</h2>
          </div>
          {user.demo ? <DemoNote /> : await body(part, user)}
        </div>
      </div>
    </main>
  );
}

/** 한 칸 안의 작은 제목 */
const Sub = ({ children }: { children: React.ReactNode }) => <h3 className="set-sub">{children}</h3>;

/** 이름 왼쪽, 고르는 것 오른쪽인 줄 */
function Row({ label, meta, children, id }: { label: string; meta?: React.ReactNode; children?: React.ReactNode; id?: string }) {
  return (
    <li className="ui-row" id={id}>
      <span className="ui-row-main">
        <span className="ui-row-title">{label}</span>
        {meta && <span className="ui-row-meta">{meta}</span>}
      </span>
      {children}
    </li>
  );
}

async function body(part: Part, user: Awaited<ReturnType<typeof requireUser>>) {
  if (part === "general")
    return (
      <section className="ui-sheet set-sheet">
        <div className="set-me">
          <Avatar name={user.name} large />
          <span className="ui-row-main">
            <span className="ui-row-title">{user.name}</span>
            <span className="ui-row-meta">{user.email}</span>
          </span>
        </div>
        <ul className="ui-list">
          <li>
            <Fold label="이름 바꾸기">
              <ActionForm action={rename} submit="바꾸기" inline fields={[{ name: "name", label: "이름", required: true, auto: "name", value: user.name }]} />
            </Fold>
          </li>
          <li>
            <Fold label="비밀번호 바꾸기">
              <ActionForm
                action={changePassword}
                submit="비밀번호 바꾸기"
                fields={[
                  { name: "password", label: "지금 비밀번호", type: "password", required: true, auto: "current-password" },
                  { name: "next", label: "새 비밀번호 (8자 이상)", type: "password", required: true, auto: "new-password" },
                ]}
              />
            </Fold>
          </li>
          <li id="number">
            <MyNumber />
          </li>
          <Go href="/classes" label="수업" meta="선생님" />
          <li>
            <CareerForm career={user.career} />
          </li>
          <li id="school">
            <Fold label="학교 (선택)">
              <ActionForm action={setSchool} submit="저장" inline fields={[{ name: "school", label: "학교 이름 (다른 AI에 보낼 때 가려요)", value: mySchool(user.id), placeholder: "한빛고등학교" }]} />
            </Fold>
          </li>
        </ul>
      </section>
    );

  if (part === "notify")
    return (
      <section className="ui-sheet set-sheet">
        <ul className="ui-list">
          <PushSwitch />
          <li>
            <div className="ui-row acc-wrap">
              <span className="ui-row-main">
                <span className="ui-row-title">폰 달력</span>
                <span className="ui-row-meta">마감, 할 일, 모임</span>
              </span>
              <CalLink token={calToken(user.id)} />
            </div>
          </li>
          <Row label="달력 주소 바꾸기" meta="주소를 아는 사람은 내 일정을 볼 수 있어요">
            <form action={renewCal}>
              <ConfirmSubmit label="바꾸기" question="달력 주소를 바꿀까요? 예전 주소로 넣은 달력은 더 안 바뀌어요." className="btn-sm btn-quiet" />
            </form>
          </Row>
          <Go href="/notifications" label="알림 목록" />
        </ul>
      </section>
    );

  if (part === "privacy")
    return (
      <section className="ui-sheet set-sheet">
        <ul className="ui-list">
          <LearnSwitch />
          <Go href="/me/record" label="내 활동 모음" />
          <Go href="/privacy" label="개인정보 처리방침" />
        </ul>
      </section>
    );

  if (part === "ai") {
    const tokens = listTokens(user.id);
    return (
      <section className="ui-sheet set-sheet">
        <ul className="ui-list">
          <Row label="글자리 AI" meta="보고서 화면에서 바로">
            <span className="ui-pill is-ok">켜짐</span>
          </Row>
        </ul>
        <Sub>MCP 토큰</Sub>
        <ul className="ui-list">
          {tokens.map((t) => (
            <Row
              key={t.id}
              label={t.name}
              meta={
                <>
                  만든 날 <Time value={t.created_at} />, 마지막 사용 {t.last_used_at ? <Time value={t.last_used_at} /> : "없음"}
                </>
              }
            >
              <form action={removeToken}>
                <input type="hidden" name="id" value={t.id} />
                <button type="submit" className="btn-sm btn-quiet">
                  삭제
                </button>
              </form>
            </Row>
          ))}
        </ul>
        <div className="acc-token-new">
          <ActionForm action={newToken} submit="토큰 만들기" inline fields={[{ name: "name", label: "토큰 이름", placeholder: "노트북 Claude Code" }]} />
        </div>
      </section>
    );
  }

  if (part === "plan") {
    const teams = listTeams(user.id);
    return (
      <section className="ui-sheet set-sheet">
        <ul className="ui-list">
          <Row label="모둠 패스" meta={`모둠 하나 ${PASS.days}일, 자동 결제 없음`}>
            <span className="set-value">{PASS.price.toLocaleString()}원</span>
          </Row>
        </ul>
        {teams.length > 0 && (
          <>
            <Sub>내 모둠</Sub>
            <ul className="ui-list">
              {teams.map((t) => (
                <Go key={t.id} href={`/teams/${t.id}/pass`} label={t.name} meta={hasPass(t.id) ? `모둠 패스, ${new Date(passOf(t.id).expires_at!).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul" })}까지` : "무료"} />
              ))}
            </ul>
          </>
        )}
        <ul className="ui-list set-gap">
          <Go href="/refund" label="환불 규정" />
        </ul>
      </section>
    );
  }

  const alone = listTeams(user.id)
    .filter((t) => t.member_count === 1)
    .map((t) => t.name);
  return (
    <section className="ui-sheet set-sheet">
      <ul className="ui-list">
        <Row label="이메일">
          <span className="set-value">{user.email}</span>
        </Row>
        <li>
          <form action={logout}>
            <button type="submit" className="ui-row acc-row-btn" aria-label="로그아웃">
              <span className="ui-row-title">로그아웃</span>
              <LogOut size={18} className="acc-chev" aria-hidden />
            </button>
          </form>
        </li>
        <li>
          <Fold id="bye" label="탈퇴하기">
            <p className="acc-warn">
              계정은 바로 지워지고 되돌릴 수 없어요. 모둠에 쓴 글은 &quot;탈퇴한 사람&quot;으로 남아요.
              {alone.length > 0 && ` 혼자인 모둠(${alone.join(", ")})은 보고서와 파일까지 지워져요.`}
            </p>
            <ActionForm action={removeMe} submit="탈퇴하기" fields={[{ name: "password", label: "비밀번호", type: "password", required: true, auto: "current-password" }]} />
          </Fold>
        </li>
      </ul>
    </section>
  );
}

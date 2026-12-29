import Link from "next/link";
import { Bell, ChevronDown, ChevronRight, ClipboardList, GraduationCap, LogOut, Plug } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { listTeams } from "@/lib/teams";
import ActionForm from "@/components/ActionForm";
import Avatar from "@/components/Avatar";
import MyNumber from "@/components/MyNumber";
import LearnSwitch from "@/components/LearnSwitch";
import { changePassword, logout } from "../actions";
import { removeMe, rename } from "../people";

export const dynamic = "force-dynamic";
export const metadata = { title: "내 계정 | 글자리" };

const LINKS = [
  { href: "/me/record", label: "내 활동 모음", Icon: ClipboardList },
  { href: "/settings", label: "AI 연결", Icon: Plug },
  { href: "/notifications", label: "알림", Icon: Bell },
  { href: "/classes", label: "수업", meta: "선생님", Icon: GraduationCap },
];

/** 접었다 펴는 줄 (이름, 비밀번호, 탈퇴). 자주 안 쓰는 칸은 눌러야 보인다 */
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

/** 설정 목록처럼: 위에 내 이름, 아래로 줄을 눌러 들어간다 */
export default async function MePage() {
  const user = await requireUser("/me");
  const alone = listTeams(user.id).filter((t) => t.member_count === 1).map((t) => t.name);
  return (
    <main className="ui-page is-narrow">
      <div className="ui-head">
        <h1>내 계정</h1>
      </div>

      <section className="ui-sheet">
        <ul className="ui-list">
          <li className="ui-row">
            <Avatar name={user.name} large />
            <span className="ui-row-main">
              <span className="ui-row-title">{user.name}</span>
              <span className="ui-row-meta">{user.email}</span>
            </span>
          </li>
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
        </ul>
      </section>

      <section className="ui-sheet" id="number">
        <MyNumber />
      </section>

      <section className="ui-sheet">
        <ul className="ui-list">
          {LINKS.map(({ href, label, meta, Icon }) => (
            <li key={href}>
              <Link href={href} className="ui-row">
                <Icon size={20} className="acc-ic" aria-hidden />
                <span className="ui-row-main">
                  <span className="ui-row-title">{label}</span>
                </span>
                {meta && <span className="ui-meta">{meta}</span>}
                <ChevronRight size={18} className="acc-chev" aria-hidden />
              </Link>
            </li>
          ))}
          <LearnSwitch />
        </ul>
      </section>

      <section className="ui-sheet">
        <ul className="ui-list">
          <li>
            <form action={logout}>
              <button type="submit" className="ui-row acc-row-btn" aria-label="로그아웃">
                <LogOut size={20} className="acc-ic" aria-hidden />
                <span className="ui-row-title">로그아웃</span>
              </button>
            </form>
          </li>
          <li>
            <Fold id="bye" label="탈퇴하기">
              <p className="acc-warn">
                계정은 바로 지워지고 되돌릴 수 없어요. 모둠에 쓴 글은 &quot;탈퇴한 사람&quot;으로 남아요.
                {alone.length > 0 && ` 혼자인 모둠(${alone.join(", ")})은 문서와 파일까지 지워져요.`}
              </p>
              <ActionForm action={removeMe} submit="탈퇴하기" fields={[{ name: "password", label: "비밀번호", type: "password", required: true, auto: "current-password" }]} />
            </Fold>
          </li>
        </ul>
      </section>
    </main>
  );
}

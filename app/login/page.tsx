import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser, safeNext } from "@/lib/auth";
import ActionForm from "@/components/ActionForm";
import AuthShell from "@/components/AuthShell";
import DropCopies from "@/components/DropCopies";
import { login } from "../actions";
import { loginByNumber } from "../people";
import { publicMeta } from "@/lib/seo";

export const metadata = publicMeta("/login", "로그인 | 글자리", "글자리에 로그인하고 우리 모둠 보고서를 이어서 써요.");

/** 학교 컴퓨터처럼 여럿이 쓰는 기기: 창을 닫거나 4시간이 지나면 로그아웃 */
const SHARED = { name: "shared", label: "공용 컴퓨터", type: "checkbox" };

/** by=number: 휴대폰에 뜬 숫자로, out: 로그아웃하거나 탈퇴(bye)하고 왔다 */
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; out?: string; by?: string }> }) {
  const { next, out, by } = await searchParams;
  if (await currentUser()) redirect(safeNext(next));
  const to = (q: string) => `/login?${new URLSearchParams({ ...(next && { next: safeNext(next) }), ...(q && { by: q }) })}`;
  return (
    <AuthShell bare>
      {out && <DropCopies />}
      {out === "bye" && <p className="ui-banner">탈퇴했어요.</p>}
      {by === "number" ? (
        <>
          <h1>휴대폰 숫자로 로그인</h1>
          <ActionForm
            action={loginByNumber.bind(null, safeNext(next))}
            submit="로그인"
            fields={[{ name: "code", label: "숫자 8자리", required: true, auto: "off", mode: "numeric" }, { ...SHARED, value: "1" }]}
          />
          <p className="auth-links">
            <Link href={to("")}>이메일로 로그인</Link>
          </p>
        </>
      ) : (
        <>
          <h1>로그인</h1>
          <ActionForm
            action={login.bind(null, safeNext(next))}
            submit="로그인"
            fields={[
              { name: "email", label: "이메일", type: "email", required: true, auto: "username" },
              { name: "password", label: "비밀번호", type: "password", required: true, auto: "current-password" },
              SHARED,
            ]}
          />
          <p className="auth-links">
            <Link href={to("number")}>휴대폰 숫자로 로그인</Link>
            <Link href={next ? `/signup?next=${encodeURIComponent(safeNext(next))}` : "/signup"}>회원가입</Link>
          </p>
        </>
      )}
    </AuthShell>
  );
}

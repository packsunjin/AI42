import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser, safeNext } from "@/lib/auth";
import ActionForm from "@/components/ActionForm";
import AuthShell from "@/components/AuthShell";
import DropCopies from "@/components/DropCopies";
import { login } from "../actions";
import { loginByNumber } from "../people";

/** 학교 컴퓨터처럼 여럿이 쓰는 기기 */
const SHARED = { name: "shared", label: "같이 쓰는 컴퓨터예요. 창을 닫거나 네 시간이 지나면 저절로 로그아웃돼요.", type: "checkbox" };

/** by=number: 휴대폰에 뜬 숫자로, out: 로그아웃하거나 탈퇴(bye)하고 왔다 */
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; out?: string; by?: string }> }) {
  const { next, out, by } = await searchParams;
  if (await currentUser()) redirect(safeNext(next));
  const to = (q: string) => `/login?${new URLSearchParams({ ...(next && { next: safeNext(next) }), ...(q && { by: q }) })}`;
  return (
    <AuthShell>
      {out && <DropCopies />}
      {out === "bye" && <p className="banner">탈퇴했어요. 이름과 이메일, 비밀번호는 모두 지웠어요.</p>}
      {by === "number" ? (
        <>
          <h1>휴대폰 숫자로 로그인</h1>
          <p className="muted">휴대폰에서 글자리를 열고, 맨 위의 동그란 내 이름을 누른 다음 &quot;숫자 받기&quot;를 누르세요.</p>
          <ActionForm
            action={loginByNumber.bind(null, safeNext(next))}
            submit="로그인"
            fields={[{ name: "code", label: "휴대폰에 뜬 숫자 여덟 자리", required: true, auto: "off", mode: "numeric" }, { ...SHARED, value: "1" }]}
          />
          <p className="muted" style={{ marginTop: 16 }}>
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
          <p className="muted" style={{ marginTop: 16 }}>
            휴대폰에 로그인되어 있으면 <Link href={to("number")}>휴대폰 숫자로 로그인</Link>
          </p>
          <p className="muted" style={{ marginTop: 8 }}>
            처음이면 <Link href={next ? `/signup?next=${encodeURIComponent(safeNext(next))}` : "/signup"}>회원가입</Link>
          </p>
        </>
      )}
    </AuthShell>
  );
}

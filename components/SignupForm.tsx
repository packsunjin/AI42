import Link from "next/link";
import { signup } from "@/app/actions";
import ActionForm from "./ActionForm";

/** 가입 칸 (가입 화면, 초대 링크) */
export default function SignupForm({ next = "", submit = "가입하기" }: { next?: string; submit?: string }) {
  return (
    <>
      <ActionForm
        action={signup.bind(null, next)}
        submit={submit}
        fields={[
          { name: "name", label: "이름", required: true, auto: "name" },
          { name: "email", label: "이메일", type: "email", required: true, auto: "username" },
          { name: "password", label: "비밀번호", placeholder: "8자 이상", type: "password", required: true, auto: "new-password" },
        ]}
      />
      {/* 만 14세 미만은 보호자 동의가 있어야 개인정보를 받을 수 있다 */}
      <p className="auth-legal">
        가입하면 <Link href="/terms">이용약관</Link>과 <Link href="/privacy">개인정보처리방침</Link>에 동의합니다. 만 14세 미만은 보호자 동의 필요.
      </p>
      <p className="auth-links">
        계정이 있나요? <Link href={next ? `/login?next=${encodeURIComponent(next)}` : "/login"}>로그인</Link>
      </p>
    </>
  );
}

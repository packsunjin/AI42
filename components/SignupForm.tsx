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
          { name: "name", label: "이름", required: true, auto: "name", hint: "모둠원과 선생님께 보이는 이름이에요" },
          { name: "email", label: "이메일", type: "email", required: true, auto: "username" },
          { name: "password", label: "비밀번호 (8자 이상)", type: "password", required: true, auto: "new-password" },
        ]}
      />
      <p className="muted" style={{ marginTop: 14, fontSize: 13 }}>
        가입하면 <Link href="/terms">이용약관</Link>과 <Link href="/privacy">개인정보처리방침</Link>에 동의하는 거예요. 만 14세 미만은 보호자
        동의가 필요해요.
      </p>
      <p className="muted" style={{ marginTop: 16 }}>
        계정이 있으면 <Link href={next ? `/login?next=${encodeURIComponent(next)}` : "/login"}>로그인</Link>
      </p>
    </>
  );
}

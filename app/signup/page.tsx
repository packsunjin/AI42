import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import ActionForm from "@/components/ActionForm";
import AuthShell from "@/components/AuthShell";
import { signup } from "../actions";

export default async function SignupPage() {
  if (await currentUser()) redirect("/teams");
  return (
    <AuthShell>
      <h1>가입하기</h1>
      <p className="muted">가입하면 바로 모둠을 만들 수 있어요. 무료예요.</p>
      <ActionForm
        action={signup}
        submit="가입하기"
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
        계정이 있으면 <Link href="/login">로그인</Link>
      </p>
    </AuthShell>
  );
}

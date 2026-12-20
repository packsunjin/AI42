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
      <h1>무료로 시작하기</h1>
      <p className="muted">1분이면 팀을 만들 수 있어요.</p>
      <ActionForm
        action={signup}
        submit="가입하기"
        fields={[
          { name: "name", label: "이름", required: true },
          { name: "email", label: "이메일", type: "email", required: true },
          { name: "password", label: "비밀번호 (8자 이상)", type: "password", required: true },
        ]}
      />
      <p className="muted" style={{ marginTop: 16, textAlign: "center" }}>
        계정이 있으면 <Link href="/login">로그인</Link>
      </p>
    </AuthShell>
  );
}

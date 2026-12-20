import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import ActionForm from "@/components/ActionForm";
import AuthShell from "@/components/AuthShell";
import { login } from "../actions";

export default async function LoginPage() {
  if (await currentUser()) redirect("/teams");
  return (
    <AuthShell>
      <h1>다시 만나서 반가워요</h1>
      <p className="muted">이메일로 로그인하세요.</p>
      <ActionForm
        action={login}
        submit="로그인"
        fields={[
          { name: "email", label: "이메일", type: "email", required: true },
          { name: "password", label: "비밀번호", type: "password", required: true },
        ]}
      />
      <p className="muted" style={{ marginTop: 16, textAlign: "center" }}>
        처음이면 <Link href="/signup">회원가입</Link>
      </p>
    </AuthShell>
  );
}

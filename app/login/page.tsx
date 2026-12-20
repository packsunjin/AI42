import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import ActionForm from "@/components/ActionForm";
import { login } from "../actions";

export default async function LoginPage() {
  if (await currentUser()) redirect("/teams");
  return (
    <main className="narrow">
      <div className="card stack">
        <h1>로그인</h1>
        <ActionForm
          action={login}
          submit="로그인"
          fields={[
            { name: "email", label: "이메일", type: "email", required: true, autoComplete: "email" },
            { name: "password", label: "비밀번호", type: "password", required: true, autoComplete: "current-password" },
          ]}
        />
        <p className="muted">처음이에요? <Link href="/signup">회원가입</Link></p>
      </div>
    </main>
  );
}

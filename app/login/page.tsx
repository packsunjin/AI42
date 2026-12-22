import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser, safeNext } from "@/lib/auth";
import ActionForm from "@/components/ActionForm";
import AuthShell from "@/components/AuthShell";
import DropCopies from "@/components/DropCopies";
import { login } from "../actions";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; out?: string }> }) {
  const { next, out } = await searchParams;
  if (await currentUser()) redirect(safeNext(next));
  return (
    <AuthShell>
      {out && <DropCopies />}
      <h1>로그인</h1>
      <ActionForm
        action={login.bind(null, safeNext(next))}
        submit="로그인"
        fields={[
          { name: "email", label: "이메일", type: "email", required: true, auto: "username" },
          { name: "password", label: "비밀번호", type: "password", required: true, auto: "current-password" },
        ]}
      />
      <p className="muted" style={{ marginTop: 16 }}>
        처음이면 <Link href="/signup">회원가입</Link>
      </p>
    </AuthShell>
  );
}

import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import ActionForm from "@/components/ActionForm";
import { login } from "../actions";

export default async function LoginPage() {
  if (await currentUser()) redirect("/teams");
  return (
    <main>
      <h1>로그인</h1>
      <ActionForm
        action={login}
        submit="로그인"
        fields={[
          { name: "email", label: "이메일", type: "email", required: true },
          { name: "password", label: "비밀번호", type: "password", required: true },
        ]}
      />
      <p>처음이면 <Link href="/signup">회원가입</Link></p>
    </main>
  );
}

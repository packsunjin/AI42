import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import ActionForm from "@/components/ActionForm";
import { signup } from "../actions";

export default async function SignupPage() {
  if (await currentUser()) redirect("/teams");
  return (
    <main>
      <h1>회원가입</h1>
      <ActionForm
        action={signup}
        submit="가입하기"
        fields={[
          { name: "name", label: "이름", required: true },
          { name: "email", label: "이메일", type: "email", required: true },
          { name: "password", label: "비밀번호 (8자 이상)", type: "password", required: true },
        ]}
      />
      <p>계정이 있으면 <Link href="/login">로그인</Link></p>
    </main>
  );
}

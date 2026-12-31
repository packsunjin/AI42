import { redirect } from "next/navigation";
import { currentUser, safeNext } from "@/lib/auth";
import AuthShell from "@/components/AuthShell";
import SignupForm from "@/components/SignupForm";
import { publicMeta } from "@/lib/seo";

export const metadata = publicMeta("/signup", "가입 | 글자리", "가입하고 우리 모둠을 만들어요. 무료로 시작해요.");

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  if (await currentUser()) redirect(safeNext(next));
  return (
    <AuthShell bare>
      <h1>회원가입</h1>
      <SignupForm next={next && safeNext(next)} />
    </AuthShell>
  );
}

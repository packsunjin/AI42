import { redirect } from "next/navigation";
import { currentUser, safeNext } from "@/lib/auth";
import AuthShell from "@/components/AuthShell";
import SignupForm from "@/components/SignupForm";

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  if (await currentUser()) redirect(safeNext(next));
  return (
    <AuthShell>
      <h1>가입하기</h1>
      <p className="muted">가입하면 바로 모둠을 만들 수 있어요. 무료예요.</p>
      <SignupForm next={next && safeNext(next)} />
    </AuthShell>
  );
}

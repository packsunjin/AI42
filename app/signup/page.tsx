import { redirect } from "next/navigation";
import { currentUser, safeNext } from "@/lib/auth";
import AuthShell from "@/components/AuthShell";
import SignupForm from "@/components/SignupForm";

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

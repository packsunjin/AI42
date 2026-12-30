import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { answersOf, interviewOf } from "@/lib/interview";
import Interview from "./Interview";
import "./interview.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "면접 준비 | 글자리" };

/** 면접 준비: 내 보고서마다 나올 질문과 생기부 공통 질문을 하나씩 답해 본다 */
export default async function InterviewPage() {
  const user = await requireUser("/interview");
  const groups = interviewOf(user.id, user.career);
  const saved = answersOf(user.id);
  return (
    <main className="ui-page is-narrow rec iv">
      <div className="ui-head">
        <Link href="/check" className="ui-back" aria-label="생기부 점검표">
          <ChevronLeft size={22} aria-hidden />
        </Link>
        <h1>면접 준비</h1>
      </div>
      <Interview groups={groups} saved={saved} />
    </main>
  );
}

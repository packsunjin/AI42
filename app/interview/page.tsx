import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { answersOf, interviewOf } from "@/lib/interview";
import DrillTail from "@/components/DrillTail";
import { lastDrills, tailsOf } from "@/lib/drillStore";
import Interview from "./Interview";
import "./interview.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "면접 준비 | 글자리" };

/** 면접 준비: 내 보고서마다 나올 질문과 생기부 공통 질문을 하나씩 답해 본다 */
export default async function InterviewPage({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  const tail = (await searchParams).mode === "tail";
  const user = await requireUser(tail ? "/interview?mode=tail" : "/interview");
  return (
    <main className="ui-page is-narrow rec iv">
      <div className="ui-head">
        <Link href="/check" className="ui-back" aria-label="생기부 점검표">
          <ChevronLeft size={22} aria-hidden />
        </Link>
        <h1>면접 준비</h1>
      </div>
      <nav className="seg iv-mode" aria-label="연습 방식">
        <Link href="/interview" aria-current={tail ? undefined : "page"}>
          질문 연습
        </Link>
        <Link href="/interview?mode=tail" aria-current={tail ? "page" : undefined}>
          꼬리 질문
        </Link>
      </nav>
      {tail ? (
        <DrillTail chains={tailsOf(user.id, user.career)} last={lastDrills(user.id)} />
      ) : (
        <Interview groups={interviewOf(user.id, user.career)} saved={answersOf(user.id)} />
      )}
    </main>
  );
}

import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { fitSubjects } from "@/lib/recordFitData";
import RecordFit from "@/components/RecordFit";
import "./fit.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "과목별 세특 맞추기 | 글자리" };

/** 과목마다 내 활동 요약, 독서 기록, 실험 일지를 골라 NEIS 바이트 한도에 맞춘 세특 초안으로 */
export default async function RecordFitPage() {
  const user = await requireUser("/record/fit");
  const subjects = fitSubjects(user.id, user.career);
  return (
    <main className="ui-page is-narrow rec">
      <div className="ui-head">
        <Link href="/story" className="ui-back" aria-label="내 탐구 흐름">
          <ChevronLeft size={22} aria-hidden />
        </Link>
        <h1>과목별 세특 맞추기</h1>
      </div>
      <RecordFit subjects={subjects} career={user.career} />
    </main>
  );
}

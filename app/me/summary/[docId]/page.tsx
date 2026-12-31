import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { getDoc } from "@/lib/docs";
import { getTeamFor, realRoleIn as roleIn } from "@/lib/teams"; // 학년을 끝낸 모둠도 내 기록은 본다
import { SLOTS, summaryOf } from "@/lib/summary";
import SummarySheet from "@/components/SummarySheet";

export const dynamic = "force-dynamic";
export const metadata = { title: "활동 요약 | 글자리" };

/** 선생님께 낼 활동 요약 (세특 참고자료): 이 보고서에서 내가 한 부분만 */
export default async function SummaryPage({ params }: { params: Promise<{ docId: string }> }) {
  const { docId } = await params;
  const user = await requireUser(`/me/summary/${docId}`);
  const doc = getDoc(Number(docId));
  const role = doc ? roleIn(doc.team_id, user.id) : null;
  if (!doc || !role || role === "teacher") notFound();
  const team = getTeamFor(doc.team_id, user.id);
  const s = summaryOf(doc, user.id);
  return (
    <main className="ui-page is-narrow rec">
      <div className="ui-head">
        <Link href={`/teams/${doc.team_id}`} className="ui-back" aria-label="모둠">
          <ChevronLeft size={22} aria-hidden />
        </Link>
        <h1>선생님께 낼 활동 요약</h1>
      </div>
      <p className="ui-meta">
        {team?.name} <Link href={`/docs/${doc.id}`}>{doc.title}</Link> {user.name}
      </p>
      <SummarySheet docId={doc.id} title={doc.title} name={user.name} slots={SLOTS} start={s.slots} />
    </main>
  );
}

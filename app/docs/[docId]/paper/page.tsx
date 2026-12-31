import "next/link"; // 속도: 이 화면 묶음에 Link를 넣는다 (없으면 Next.js가 위쪽 화면의 JS를 같이 실어 보낸다)
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getTeamFor, roleIn } from "@/lib/teams";
import { docState, getDoc } from "@/lib/docs";
import { aiLines, aiLog } from "@/lib/aiLog";
import { toB64 } from "@/lib/b64";
import { coverOf } from "@/lib/cover";
import PaperView from "@/components/PaperView";
import FollowUp from "@/components/FollowUp";
import SubmitBadge from "@/components/SubmitBadge";
import SubmitButton from "@/components/SubmitButton";
import { submissionSummary } from "@/lib/submission";

export const dynamic = "force-dynamic";

export default async function PaperPage({ params }: { params: Promise<{ docId: string }> }) {
  const { docId } = await params;
  const user = await requireUser(`/docs/${docId}/paper`);
  const doc = getDoc(Number(docId));
  const role = doc ? roleIn(doc.team_id, user.id) : null;
  if (!doc || !role) notFound();
  const sub = submissionSummary(doc.id);

  return (
    <main data-full className="out-page">
      <PaperView
        docId={doc.id}
        teamId={doc.team_id}
        title={doc.title}
        kind={doc.kind}
        state={toB64(docState(doc.id))}
        start={coverOf(doc, getTeamFor(doc.team_id, user.id)!)}
        ai={aiLines(aiLog(doc.id))}
        readOnly={role === "teacher"}
        extra={
          <>
            <SubmitBadge docId={doc.id} initial={sub} />
            {role !== "teacher" && <SubmitButton docId={doc.id} done={!!sub} />}
          </>
        }
      />
      {role !== "teacher" && (
        <div className="ui-page is-wide no-print">
          <FollowUp docId={doc.id} mode="panel" />
        </div>
      )}
    </main>
  );
}

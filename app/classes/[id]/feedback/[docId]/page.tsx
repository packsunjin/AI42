import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { classFor } from "@/lib/classes";
import { listComments } from "@/lib/docs";
import { classDoc, docParts } from "@/lib/teacher";
import { roleIn } from "@/lib/teams";
import TeacherFeedback from "@/components/TeacherFeedback";

export const dynamic = "force-dynamic";
export const metadata = { title: "한 번에 피드백 | 글자리" };

export default async function FeedbackPage({ params }: { params: Promise<{ id: string; docId: string }> }) {
  const user = await requireUser();
  const p = await params;
  const c = classFor(Number(p.id), user.id);
  const doc = c ? classDoc(c.id, Number(p.docId)) : null;
  if (!c || !doc || roleIn(doc.team_id, user.id) !== "teacher") notFound();
  const parts = docParts(doc.id);
  const mine = listComments(doc.id).filter((x) => x.user_id === user.id);
  const given = parts.map((s) => mine.filter((x) => x.quote === s.head.slice(0, 300) && s.head).map((x) => ({ id: x.id, body: x.body, at: x.created_at })));
  return (
    <main className="ui-page">
      <div className="ui-head acc-wrap acc-head">
        <Link href={`/classes/${c.id}#reports`} className="ui-back" aria-label={c.name}>
          <ChevronLeft size={22} aria-hidden />
        </Link>
        <h1>{doc.title}</h1>
        <div className="ui-actions">
          <span className="ui-meta">{doc.team}</span>
          <Link href={`/docs/${doc.id}#comments`} className="btn-sm">
            보고서 열기
          </Link>
        </div>
      </div>
      <TeacherFeedback classId={c.id} docId={doc.id} parts={parts} given={given} />
    </main>
  );
}

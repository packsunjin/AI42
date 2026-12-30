import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { classFor } from "@/lib/classes";
import { classFacts } from "@/lib/teacher";
import TeacherNotes from "@/components/TeacherNotes";

export const dynamic = "force-dynamic";
export const metadata = { title: "세특 초안 | 글자리" };

export default async function NotesPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const c = classFor(Number((await params).id), user.id);
  if (!c) notFound();
  const facts = classFacts(c.id);
  return (
    <main className="ui-page">
      <div className="ui-head acc-wrap acc-head">
        <Link href={`/classes/${c.id}`} className="ui-back" aria-label={c.name}>
          <ChevronLeft size={22} aria-hidden />
        </Link>
        <h1>세특 초안</h1>
        <span className="ui-pill is-hl">초안</span>
      </div>
      {facts.length === 0 ? (
        <section className="ui-sheet">
          <p className="ui-empty cls-empty">연결된 모둠이 없어요</p>
        </section>
      ) : (
        <TeacherNotes classId={c.id} className={c.name} facts={facts} />
      )}
    </main>
  );
}

import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { classFor } from "@/lib/classes";
import { classSeteuk } from "@/lib/teacherSeteuk";
import TeacherSeteuk from "@/components/TeacherSeteuk";
import "../../../record/fit/fit.css";
import "./seteuk.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "세특 쓰기 | 글자리" };

/** 학생마다 기록에서 고른 조각으로 세특 초안 (선생님만) */
export default async function SeteukPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const c = classFor(Number((await params).id), user.id);
  if (!c) notFound();
  const students = classSeteuk(c.id);
  return (
    <main className="ui-page">
      <div className="ui-head acc-wrap acc-head">
        <Link href={`/classes/${c.id}`} className="ui-back" aria-label={c.name}>
          <ChevronLeft size={22} aria-hidden />
        </Link>
        <h1>세특 쓰기</h1>
        <span className="ui-pill is-hl">초안</span>
        {students.length > 0 && (
          <Link href={`/classes/${c.id}/seteuk/export`} className="btn-sm stk-export">
            반 전체 내보내기
          </Link>
        )}
      </div>
      {students.length === 0 ? (
        <section className="ui-sheet">
          <p className="ui-empty cls-empty">연결된 모둠이 없어요</p>
        </section>
      ) : (
        <TeacherSeteuk classId={c.id} students={students} />
      )}
    </main>
  );
}

import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { classFor } from "@/lib/classes";
import { classNumbers } from "@/lib/seteukExport";
import { classSeteuk } from "@/lib/teacherSeteuk";
import SeteukExport from "./SeteukExport";
import "../../../../record/fit/fit.css";
import "./export.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "반 전체 내보내기 | 글자리" };

/** 반 전체 세특을 한 표로, 엑셀(CSV)과 나이스 붙여넣기용 글로 (이 수업 선생님만) */
export default async function SeteukExportPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const c = classFor(Number((await params).id), user.id);
  if (!c) notFound();
  const students = classSeteuk(c.id);
  const nos = classNumbers(c.id);
  return (
    <main className="ui-page">
      <div className="ui-head acc-wrap acc-head">
        <Link href={`/classes/${c.id}/seteuk`} className="ui-back" aria-label="세특 쓰기">
          <ChevronLeft size={22} aria-hidden />
        </Link>
        <h1>반 전체 내보내기</h1>
      </div>
      {students.length === 0 ? (
        <section className="ui-sheet">
          <p className="ui-empty cls-empty">연결된 모둠이 없어요</p>
        </section>
      ) : (
        <SeteukExport classId={c.id} students={students} numbers={Object.fromEntries(nos)} />
      )}
    </main>
  );
}

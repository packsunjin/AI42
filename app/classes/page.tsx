import Link from "next/link";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { endedClasses, myClasses } from "@/lib/classes";
import { newClass } from "@/app/actions";
import ActionForm from "@/components/ActionForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "수업 | 글자리" };

export default async function ClassesPage() {
  const user = await requireUser();
  const classes = myClasses(user.id);
  const ended = endedClasses(user.id); // 학년을 끝낸 수업 (BE r24)
  return (
    <main className="ui-page is-narrow">
      <div className="ui-head">
        <Link href="/me" className="ui-back acc-back" aria-label="내 계정">
          <ChevronLeft size={22} aria-hidden />
        </Link>
        <h1>수업</h1>
      </div>
      <section className="ui-sheet cls-sheet">
        {classes.length > 0 && (
          <ul className="ui-list">
            {classes.map((c) => (
              <li key={c.id}>
                <Link href={`/classes/${c.id}`} className="ui-row">
                  <span className="ui-row-main">
                    <span className="ui-row-title">{c.name}</span>
                    <span className="ui-row-meta">모둠 {c.teams}개, 코드 {c.code}</span>
                  </span>
                  {!!c.live && <span className="ui-pill is-hl">수업 중</span>}
                  <ChevronRight size={18} className="acc-chev" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        )}
        <div className="cls-new">
          <ActionForm action={newClass} submit="수업 만들기" inline fields={[{ name: "name", label: classes.length ? "새 수업" : "첫 수업 이름", placeholder: "2학년 3반 과학", required: true }]} />
        </div>
      </section>
      {ended.length > 0 && (
        <details className="ui-sheet acc-fold cls-ended" id="ended">
          <summary>
            <span>
              학년 끝낸 수업<span className="ui-num">{ended.length}</span>
            </span>
            <ChevronDown size={18} className="acc-chev" aria-hidden />
          </summary>
          <ul className="ui-list">
            {ended.map((c) => (
              <li key={c.id}>
                <Link href={`/classes/${c.id}`} className="ui-row">
                  <span className="ui-row-main">
                    <span className="ui-row-title">{c.name}</span>
                    <span className="ui-row-meta">모둠 {c.teams}개</span>
                  </span>
                  <ChevronRight size={18} className="acc-chev" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </details>
      )}
    </main>
  );
}

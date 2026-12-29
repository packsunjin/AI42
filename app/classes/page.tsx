import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { myClasses } from "@/lib/classes";
import { newClass } from "@/app/actions";
import ActionForm from "@/components/ActionForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "수업 | 글자리" };

export default async function ClassesPage() {
  const user = await requireUser();
  const classes = myClasses(user.id);
  return (
    <main className="ui-page is-narrow">
      <div className="ui-head">
        <Link href="/me" className="ui-back acc-back" aria-label="내 계정">
          <ChevronLeft size={22} aria-hidden />
        </Link>
        <h1>수업</h1>
      </div>
      <section className="ui-sheet">
        <div className="ui-sheet-head">
          <h2>
            내 수업{classes.length > 0 && <span className="ui-num">{classes.length}</span>}
          </h2>
        </div>
        {classes.length === 0 ? (
          <p className="ui-empty">수업이 없어요</p>
        ) : (
          <ul className="ui-list">
            {classes.map((c) => (
              <li key={c.id}>
                <Link href={`/classes/${c.id}`} className="ui-row">
                  <span className="ui-row-main">
                    <span className="ui-row-title">{c.name}</span>
                    <span className="ui-row-meta">모둠 {c.teams}개, 코드 {c.code}</span>
                  </span>
                  {c.live && <span className="ui-pill is-hl">수업 중</span>}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="ui-sheet">
        <div className="ui-sheet-head">
          <h2>새 수업</h2>
        </div>
        <ActionForm action={newClass} submit="수업 만들기" inline fields={[{ name: "name", label: "수업 이름", placeholder: "2학년 3반 과학", required: true }]} />
      </section>
    </main>
  );
}

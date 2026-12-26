import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { myClasses } from "@/lib/classes";
import { newClass } from "@/app/actions";
import ActionForm from "@/components/ActionForm";

export const dynamic = "force-dynamic";

export default async function ClassesPage() {
  const user = await requireUser();
  const classes = myClasses(user.id);
  return (
    <main className="narrow">
      <div className="page-head">
        <div>
          <h1>수업 (선생님용)</h1>
          <p>
            수업을 만들고 코드를 학생들에게 알려 주세요. 모둠 팀장이 코드를 넣으면 그 모둠을 읽기 전용으로 볼 수 있어요.
            수업 시작~끝 사이에 쓴 글자는 <b>수업 중 작성</b>으로 따로 셉니다. 선생님은 돈을 내지 않아요.
          </p>
        </div>
      </div>
      <section className="card">
        <h2>새 수업</h2>
        <ActionForm action={newClass} submit="수업 만들기" inline fields={[{ name: "name", label: "수업 이름 (예: 2학년 3반 과학)", required: true }]} />
      </section>
      <section className="card">
        <h2>내 수업</h2>
        {classes.length === 0 ? (
          <p className="empty">아직 만든 수업이 없어요.</p>
        ) : (
          <ul className="list">
            {classes.map((c) => (
              <li key={c.id}>
                <span className="grow">
                  <Link href={`/classes/${c.id}`}>{c.name}</Link> <small>모둠 {c.teams}개</small>
                </span>
                {c.live ? <b>수업 중</b> : <small>코드 {c.code}</small>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}

import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { listTeams, roleIn } from "@/lib/teams";
import { CAREERS, careersOf, SUBJECTS, topicsFor } from "@/lib/topics";
import { CareerSync } from "@/components/CareerForm";
import CareerTopicStart from "@/components/CareerTopicStart";

export const dynamic = "force-dynamic";
export const metadata = { title: "주제 찾기 | 글자리" };

/** 주제 찾기: 과목과 희망 진로를 잇는 탐구 주제 (lib/topics.ts) */
export default async function TopicsPage({ searchParams }: { searchParams: Promise<{ s?: string; c?: string }> }) {
  const user = await requireUser("/topics");
  const { s, c } = await searchParams;
  const mine = careersOf(user.career);
  const subject = SUBJECTS.find((x) => x === s) ?? "생명과학";
  const career = (c ?? "").trim().slice(0, 18) || mine[0] || "";
  const teams = listTeams(user.id)
    .filter((t) => roleIn(t.id, user.id) !== "teacher")
    .map((t) => ({ id: t.id, name: t.name }));
  const list = topicsFor(subject, career);
  const choices = [...new Set([...mine, career, ...CAREERS].filter(Boolean))];

  return (
    <main className="ui-page is-narrow">
      <CareerSync career={user.career} />
      <div className="ui-head">
        <h1>주제 찾기</h1>
      </div>
      <section className="ui-sheet">
        <form method="get" className="form form-inline topics-pick">
          <p>
            <label>
              과목
              <select name="s" defaultValue={subject}>
                {SUBJECTS.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
          </p>
          <p>
            <label>
              진로
              <select name="c" defaultValue={career}>
                {!career && <option value="">고르기</option>}
                {choices.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
          </p>
          <button type="submit" className="btn">
            보기
          </button>
        </form>
        {!mine.length && (
          <p>
            <Link href="/settings?s=general#career">희망 진로 정하기</Link>
          </p>
        )}
        <h2>{career ? `${career}에 이어지는 ${subject} 주제` : `${subject} 주제`}</h2>
        <ol className="topics">
          {list.map((t) => (
            <li key={t.title}>
              <h3>{t.title}</h3>
              <p>이렇게 재 보기: {t.how}</p>
              <p>후속 탐구: {t.next}</p>
              <CareerTopicStart title={t.title} teams={teams} />
            </li>
          ))}
        </ol>
      </section>
    </main>
  );
}

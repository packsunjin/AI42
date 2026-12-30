import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { listTeams, roleIn } from "@/lib/teams";
import { ALL_TOPICS, CAREERS, careersOf, labOk, LEVELS, similarTo, SUBJECTS, topicsFor, type Topic } from "@/lib/topics";
import { CareerSync } from "@/components/CareerForm";
import CareerTopicStart from "@/components/CareerTopicStart";
import OverlapList from "@/components/OverlapList";
import { myClassScope, pickOverlap } from "@/lib/overlap";

export const dynamic = "force-dynamic";
export const metadata = { title: "주제 찾기 | 글자리" };

type Q = { s?: string; c?: string; d?: string; lab?: string; o?: string };

/** 준비물 짧게: 첫 하나와 나머지 수 */
const short = (need: string) => {
  const [first, ...rest] = need.split(/,\s*/).filter(Boolean);
  return first ? (rest.length ? `${first} 외 ${rest.length}` : first) : "";
};

/** 주제 찾기: 과목과 희망 진로를 잇는 탐구 주제 (lib/topics.ts). 한 줄을 누르면 자세히 */
export default async function TopicsPage({ searchParams }: { searchParams: Promise<Q> }) {
  const user = await requireUser("/topics");
  const q = await searchParams;
  const mine = careersOf(user.career);
  const subject = SUBJECTS.find((x) => x === q.s) ?? "생명과학";
  const career = (q.c ?? "").trim().slice(0, 18) || mine[0] || "";
  const level = LEVELS.find((x) => x === q.d) ?? "";
  const lab = q.lab === "1";
  const teams = listTeams(user.id)
    .filter((t) => roleIn(t.id, user.id) !== "teacher")
    .map((t) => ({ id: t.id, name: t.name }));
  const own = topicsFor(subject, career);
  const fits = (t: Topic) => (!level || t.level === level) && (!lab || labOk(t));
  let list = own.filter(fits);
  // 거르면 셋이 안 될 수 있어 같은 과목의 다른 진로 주제로 채운다
  if ((level || lab) && list.length < 3) {
    const seen = new Set(list.map((t) => t.title));
    list = [...list, ...ALL_TOPICS.filter((t) => t.subject === subject && fits(t) && !seen.has(t.title))].slice(0, 3);
  }
  const ownTitles = new Set(own.map((t) => t.title));
  const scope = myClassScope(user.id); // 우리 반 다른 모둠과 겹치는 주제
  const choices = [...new Set([...mine, career, ...CAREERS].filter(Boolean))];
  const href = (over: Partial<Q>) => {
    const v: Q = { s: subject, c: career, d: level, lab: lab ? "1" : "", ...over };
    const p = new URLSearchParams(Object.entries(v).filter(([, x]) => x) as [string, string][]);
    return "/topics?" + p.toString();
  };
  const chip = (label: string, on: boolean, to: string) => (
    <Link href={to} aria-current={on ? "true" : undefined}>
      {on ? <strong>{label}</strong> : label}
    </Link>
  );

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
          {level && <input type="hidden" name="d" value={level} />}
          {lab && <input type="hidden" name="lab" value="1" />}
          <button type="submit" className="btn">
            보기
          </button>
        </form>
        {!mine.length && (
          <p>
            <Link href="/settings?s=general#career">희망 진로 정하기</Link>
          </p>
        )}
        <p className="topics-filter">
          난이도 {chip("전체", !level, href({ d: "", o: "" }))}{" "}
          {LEVELS.map((x) => (
            <span key={x}>{chip(x, level === x, href({ d: x, o: "" }))} </span>
          ))}
          {chip("학교 실험실에서 가능", lab, href({ lab: lab ? "" : "1", o: "" }))}
        </p>
        <h2>{career ? `${career}에 이어지는 ${subject} 주제` : `${subject} 주제`}</h2>
        {!list.length && (
          <p>
            조건에 맞는 주제가 없어요. <Link href={href({ d: "", lab: "", o: "" })}>거르기 풀기</Link>
          </p>
        )}
        <ol className="topics">
          {list.map((t) => {
            const open = q.o === t.title;
            const like = similarTo(t);
            const ov = pickOverlap(t.title, scope, career);
            return (
              <li key={t.title} id={open ? "pick" : undefined}>
                <details open={open}>
                  <summary>
                    <strong>{t.title}</strong> <small>{t.level}</small> <small>{t.days}</small> {t.need && <small>{short(t.need)}</small>}{" "}
                    {!ownTitles.has(t.title) && <small>{t.career} 주제</small>}
                    {ov.items.length > 0 && <small className="overlap-n">비슷한 주제 {ov.items.length}개</small>}
                  </summary>
                  <p>이렇게 재 보기: {t.how}</p>
                  <p>후속 탐구: {t.next}</p>
                  {t.need && <p>준비물: {t.need}</p>}
                  {t.point && <p>세특에 쓸 때: {t.point}</p>}
                  {ov.items.length > 0 && <OverlapList items={ov.items} angles={ov.angles} />}
                  <CareerTopicStart title={t.title} subject={t.subject} career={t.career} teams={teams} />
                  {like.length > 0 && (
                    <details className="topics-like">
                      <summary>비슷한 주제 더 보기</summary>
                      <ul>
                        {like.map((x) => (
                          <li key={x.title}>
                            <Link href={href({ s: x.subject, c: x.career, d: "", lab: "", o: x.title }) + "#pick"}>{x.title}</Link>{" "}
                            <small>{x.subject}</small> <small>{x.career}</small>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </details>
              </li>
            );
          })}
        </ol>
      </section>
    </main>
  );
}

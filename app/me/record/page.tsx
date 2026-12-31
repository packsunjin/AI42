import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { listTeams } from "@/lib/teams";
import { listDocs } from "@/lib/docs";
import { DEEDS, summarySentence, teamReport, type MemberReport } from "@/lib/contrib";
import CopyButton from "@/components/CopyButton";

export const dynamic = "force-dynamic";
export const metadata = { title: "내 활동 모음 | 글자리" };

/** "2026-12-03" → "2026년 12월 3일" */
const day = (d: string) => {
  const [y, m, dd] = d.split("-").map(Number);
  return `${y}년 ${m}월 ${dd}일`;
};
const period = (r: MemberReport) => {
  const [a, b] = [r.timeline[0].day, r.timeline[r.timeline.length - 1].day];
  return (a === b ? day(a) : `${day(a)} ~ ${day(b)}`) + ` (${r.days || r.timeline.length}일 활동)`;
};

/** 모둠마다 내가 한 일. 선생님이 기여도 보고서에서 보는 것과 같은 기록이라 생기부·면접 준비에 그대로 옮겨 쓴다 */
export default async function RecordPage() {
  const user = await requireUser("/me/record");
  const mine = listTeams(user.id)
    .map((t) => ({ t, r: teamReport(t.id).find((r) => r.id === user.id) })) // 선생님으로 들어간 모둠은 없다
    .filter((x): x is { t: (typeof x)["t"]; r: MemberReport } => Boolean(x.r?.timeline.length));
  const textOf = ({ t, r }: (typeof mine)[number]) =>
    [`[${t.name}] ${period(r)}`, summarySentence(r), r.facts.length ? `내가 겪은 것: ${r.facts.join(" / ")}` : ""].filter(Boolean).join("\n");
  return (
    <main className="ui-page is-narrow rec">
      <div className="ui-head">
        <Link href="/me" className="ui-back" aria-label="내 계정">
          <ChevronLeft size={22} aria-hidden />
        </Link>
        <h1>내 활동 모음</h1>
        <div className="ui-actions">
          <Link href="/story" className="btn-sm">
            내 탐구 흐름
          </Link>
          <Link href="/check" className="btn-sm">
            생기부 점검표
          </Link>
          {mine.length > 1 && <CopyButton text={mine.map(textOf).join("\n\n")} label="전체 복사" />}
        </div>
      </div>
      {mine.length === 0 ? (
        <p className="ui-sheet ui-empty">기록이 없어요</p>
      ) : (
        mine.map(({ t, r }) => (
          <section key={t.id} className="ui-sheet">
            <div className="ui-sheet-head">
              <h2>
                <Link href={`/teams/${t.id}/contrib`}>{t.name}</Link>
              </h2>
              <CopyButton text={textOf({ t, r })} />
            </div>
            <p className="ui-meta">{period(r)}</p>
            <p className="rec-sum">{summarySentence(r)}</p>
            <dl className="deed-list">
              {DEEDS.filter((d) => d.n(r) && d.more(r)).map((d) => (
                <div key={d.name}>
                  <dt>
                    {d.name} {d.say(r)}
                  </dt>
                  <dd>{d.more(r)}</dd>
                </div>
              ))}
            </dl>
            {listDocs(t.id).length > 0 && (
              <>
                <h3>선생님께 낼 활동 요약</h3>
                <ul className="rec-facts">
                  {listDocs(t.id).map((d) => (
                    <li key={d.id}>
                      <Link href={`/me/summary/${d.id}`}>{d.title}</Link>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {r.facts.length > 0 && (
              <>
                <h3>내가 겪은 것</h3>
                <ul className="rec-facts">
                  {r.facts.map((f, i) => (
                    <li key={i}>{f}</li>
                  ))}
                </ul>
              </>
            )}
          </section>
        ))
      )}
    </main>
  );
}

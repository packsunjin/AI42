import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { careerSky } from "@/lib/careerSky";
import { fitJosa } from "@/lib/josa";
import CareerSky from "@/components/CareerSky";
import "./sky.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "진로 별자리 | 글자리" };

/** 모든 모둠·학기의 내 보고서를 한 하늘에. 가운데 진로 별과 이어진 보고서가 몇 개인지 */
export default async function SkyPage() {
  const user = await requireUser("/story/sky");
  const sky = careerSky(user.id, user.career);
  const n = sky.reports.length;
  const off = sky.reports.filter((r) => !r.career);
  return (
    <main className="ui-page is-narrow sky">
      <div className="ui-head">
        <Link href="/story" className="ui-back" aria-label="내 탐구 흐름">
          <ChevronLeft size={22} aria-hidden />
        </Link>
        <h1>진로 별자리</h1>
        <div className="ui-actions">
          <Link href="/check" className="btn-sm">
            생기부 점검표
          </Link>
        </div>
      </div>
      {n === 0 ? (
        <p className="ui-sheet ui-empty">쓴 보고서가 없어요</p>
      ) : (
        <>
          <p className="sky-score">
            {sky.careers.length ? (
              <>
                일관성 <b>{sky.connected}</b>/{n} 보고서가 {sky.careers.join(", ")}
                {fitJosa(sky.careers[sky.careers.length - 1], "과")} 이어져요
              </>
            ) : (
              <>
                진로를 적으면 이어진 보고서를 세요 <Link href="/settings">설정</Link>
              </>
            )}
          </p>
          <div className="sky-stage">
            <CareerSky sky={sky} />
          </div>
          <p className="sky-legend">
            <span className="sky-key is-gold">진로와 이어짐</span>
            <span className="sky-key is-follow">후속 탐구</span>
            <span className="sky-key">같은 키워드</span>
          </p>
          {sky.careers.length > 0 && off.length > 0 && (
            <section className="ui-sheet sky-todo">
              <h2>진로와 아직 안 이어진 보고서</h2>
              <ul>
                {off.map((r) => (
                  <li key={r.id} data-id={r.id}>
                    <Link href={`/docs/${r.id}`}>{r.title}</Link> <span className="ui-meta">{r.team}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </main>
  );
}

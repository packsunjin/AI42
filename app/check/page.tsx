import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { SLOTS, myCheck } from "@/lib/summary";
import { Gather, Written } from "./Gather";
import "./check.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "생기부 점검표 | 글자리" };

/** 입학사정관이 볼 것: 보고서마다 진로 연결, 수치 근거, 후속 탐구, 내 몫, 활동 요약 */
export default async function CheckPage() {
  const user = await requireUser("/check");
  const { rows, followed, todo } = myCheck(user.id, user.career);
  const n = rows.length;
  return (
    <main className="ui-page rec check">
      <div className="ui-head">
        <Link href="/story" className="ui-back" aria-label="내 탐구 흐름">
          <ChevronLeft size={22} aria-hidden />
        </Link>
        <h1>생기부 점검표</h1>
        {n > 0 && (
          <div className="ui-actions">
            <Link href="/interview" className="btn btn-sm">
              면접 준비
            </Link>
          </div>
        )}
      </div>
      {n === 0 ? (
        <p className="ui-sheet ui-empty">쓴 보고서가 없어요</p>
      ) : (
        <>
          <ul className="ui-sheet check-counts">
            <li>
              보고서 <b>{n}개</b>
            </li>
            <li>
              진로 연결 <b>{rows.filter((r) => r.career).length}/{n}</b>
            </li>
            <li>
              수치 근거 있는 보고서 <b>{rows.filter((r) => r.numbers > 0).length}/{n}</b>
            </li>
            <li>
              후속으로 이어진 탐구 <b>{followed}</b>
            </li>
          </ul>
          {todo.length > 0 && (
            <section className="ui-sheet check-todo">
              <h2>다음에 할 것</h2>
              <ol>
                {todo.map((t) => (
                  <li key={t.text}>
                    <Link href={t.href}>{t.text}</Link>
                  </li>
                ))}
              </ol>
            </section>
          )}
          <section className="ui-sheet">
            <table className="check-table">
              <thead>
                <tr>
                  <th>보고서</th>
                  <th>진로 연결</th>
                  <th>수치 근거</th>
                  <th>후속 탐구</th>
                  <th>내 몫</th>
                  <th>활동 요약</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} data-id={r.id}>
                    <td className="check-doc">
                      <Link href={`/docs/${r.id}`} className="ui-row-title">
                        {r.title}
                      </Link>
                      <span className="ui-row-meta">
                        {r.subject} {r.kind}
                      </span>
                    </td>
                    <td data-label="진로">
                      <Dot on={r.career} />
                    </td>
                    <td data-label="수치">
                      <span className={`check-dot ${r.numbers ? "is-ok" : "is-no"}`}>{r.numbers}개</span>
                    </td>
                    <td data-label="후속">
                      <Dot on={r.next} />
                    </td>
                    <td data-label="내 몫">{r.share}%</td>
                    <td data-label="요약">
                      <Link href={`/me/summary/${r.id}`}>
                        <Written docId={r.id} />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          <section className="ui-sheet">
            <h2>학기말 모아 받기</h2>
            <Gather name={user.name} slots={SLOTS} rows={rows.map((r) => ({ id: r.id, title: r.title, subject: r.subject, start: r.start }))} />
          </section>
        </>
      )}
    </main>
  );
}

/** 색만으로 말하지 않는다: 점과 글자 */
const Dot = ({ on }: { on: boolean }) => <span className={`check-dot ${on ? "is-ok" : "is-no"}`}>{on ? "있음" : "없음"}</span>;

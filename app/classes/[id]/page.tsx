import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { classBoard, classFor, liveSession, sessions } from "@/lib/classes";
import { teamProgress } from "@/lib/next";
import { peerReport } from "@/lib/peer";
import { toggleClass } from "@/app/actions";
import CopyButton from "@/components/CopyButton";
import Dday from "@/components/Dday";
import Time from "@/components/Time";
import AutoRefresh from "@/components/AutoRefresh";

export const dynamic = "force-dynamic";
export const metadata = { title: "수업 | 글자리" };

export default async function ClassPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const c = classFor(Number((await params).id), user.id);
  if (!c) notFound();
  const live = liveSession(c.id);
  const board = classBoard(c.id);
  const past = sessions(c.id);

  return (
    <main className="ui-page">
      <AutoRefresh seconds={live ? 20 : 0} />
      <div className="ui-head acc-wrap acc-head">
        <Link href="/classes" className="ui-back" aria-label="수업 목록">
          <ChevronLeft size={22} aria-hidden />
        </Link>
        <h1>{c.name}</h1>
        <div className="ui-actions">
          <span className="ui-meta">
            코드 <code>{c.code}</code>
          </span>
          <CopyButton text={c.code} />
          <form action={toggleClass.bind(null, c.id)}>
            <button type="submit">{live ? "수업 끝" : "수업 시작"}</button>
          </form>
        </div>
      </div>
      {live && (
        <p className="ui-banner">
          <span>
            수업 중, <Time value={live.started_at} /> 시작
          </span>
        </p>
      )}

      <section className="ui-sheet">
        <div className="ui-sheet-head">
          <h2>
            모둠<span className="ui-num">{board.length}</span>
          </h2>
        </div>
        {board.length === 0 ? (
          <p className="ui-empty cls-empty">연결된 모둠이 없어요</p>
        ) : (
          <ul className="ui-list">
            {board.map((t) => {
              const p = teamProgress(t.team_id);
              const peer = peerReport(t.team_id);
              const now = t.members.filter((m) => m.recent).map((m) => m.name);
              return (
                <li key={t.team_id} className="ui-row acc-wrap">
                  <span className="ui-row-main">
                    <Link href={`/teams/${t.team_id}`} className="ui-row-title">
                      {t.team}
                    </Link>
                    <span className="ui-row-meta">{now.length ? `쓰는 중: ${now.join(", ")}` : `${t.members.length}명`}</span>
                  </span>
                  <span className="ui-row-end">
                    {p.of ? (
                      <>
                        <span className="ui-meta">
                          {p.n}/{p.of}칸
                        </span>
                        <span className="ui-bar acc-bar">
                          <i style={{ width: `${Math.round((p.n / p.of) * 100)}%` }} />
                        </span>
                        {p.gaps > 0 && <span className="ui-pill">빈 곳 {p.gaps}</span>}
                      </>
                    ) : (
                      <span className="ui-pill">문서 없음</span>
                    )}
                    {p.due && <Dday due={p.due} />}
                    <Link href={`/teams/${t.team_id}/contrib#peer`} className={peer.gave < peer.total ? "ui-pill" : "ui-pill is-ok"}>
                      서로 평가 {peer.gave}/{peer.total}
                    </Link>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {board.length > 0 && (
        <section className="ui-sheet">
          <div className="ui-sheet-head">
            <h2>사람마다 쓴 글자</h2>
          </div>
          {/* 표는 폰에서 판 안에서만 옆으로 민다 */}
          <div className="acc-table">
            <table>
              <thead>
                <tr>
                  <th>모둠</th>
                  <th>이름</th>
                  <th>수업 중</th>
                  <th>수업 밖</th>
                  <th>AI</th>
                  <th>지금</th>
                </tr>
              </thead>
              <tbody>
                {board.flatMap((t) =>
                  t.members.map((m, i) => (
                    <tr key={`${t.team_id}-${m.id}`}>
                      <td>{i === 0 && <Link href={`/teams/${t.team_id}/contrib`}>{t.team}</Link>}</td>
                      <td>{m.name}</td>
                      <td>{m.inClass.toLocaleString()}</td>
                      <td>{m.outside.toLocaleString()}</td>
                      <td>{m.ai.toLocaleString()}</td>
                      <td>{m.recent && <span className="ui-pill is-ok">쓰는 중</span>}</td>
                    </tr>
                  )),
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="ui-sheet">
        <div className="ui-sheet-head">
          <h2>수업 기록</h2>
        </div>
        {past.length === 0 ? (
          <p className="ui-empty cls-empty">기록이 없어요</p>
        ) : (
          <ul className="ui-list">
            {past.map((s) => (
              <li key={s.id} className="ui-row">
                <span className="ui-row-main">
                  <Time value={s.started_at} /> ~ {s.ended_at ? <Time value={s.ended_at} /> : "진행 중"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}

import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { classBoard, classFor, liveSession, sessions } from "@/lib/classes";
import { teamProgress } from "@/lib/next";
import { peerReport } from "@/lib/peer";
import { addTeamToClass, archiveClass, setClassSchoolAction, toggleClass } from "@/app/actions";
import ConfirmSubmit from "@/components/ConfirmSubmit";
import { all } from "@/lib/db";
import "./class.css";
import ActionForm from "@/components/ActionForm";
import CopyButton from "@/components/CopyButton";
import Dday from "@/components/Dday";
import Time from "@/components/Time";
import AutoRefresh from "@/components/AutoRefresh";
import { classReports } from "@/lib/teacher";
import OverlapClusters from "@/components/OverlapClusters";
import FeedbackTrackRate from "@/components/FeedbackTrackRate";
import { submittedAt } from "@/lib/submission";

export const dynamic = "force-dynamic";
export const metadata = { title: "수업 | 글자리" };

export default async function ClassPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ late?: string }> }) {
  const user = await requireUser();
  const c = classFor(Number((await params).id), user.id);
  if (!c) notFound();
  const onlyLate = (await searchParams).late === "1";
  const reports = classReports(c.id, user.id);
  const lateTeams = reports.filter((t) => t.late).length;
  const shown = onlyLate ? reports.filter((t) => t.late) : reports;
  const live = liveSession(c.id);
  const board = classBoard(c.id);
  const past = sessions(c.id);
  // 학생이 보낸 선생님 링크로 들어갔지만 아직 어느 수업에도 없는 모둠: 이 수업에 넣을 수 있다
  const loose = all<{ id: number; name: string }>("SELECT t.id, t.name FROM teams t JOIN team_members m ON m.team_id = t.id WHERE m.user_id = ? AND m.role = 'teacher' AND t.class_id IS NULL AND t.archived_at IS NULL ORDER BY t.name", user.id);
  const docsOf = new Map(reports.map((t) => [t.teamId, t.rows.length]));
  const sent = submittedAt(reports.flatMap((t) => t.rows.map((r) => r.docId))); // 제출본 (lib/submission.ts)

  return (
    <main className="ui-page">
      <AutoRefresh seconds={live ? 20 : 0} />
      <div className="ui-head acc-wrap acc-head">
        <Link href="/classes" className="ui-back" aria-label="수업 목록">
          <ChevronLeft size={22} aria-hidden />
        </Link>
        <h1>{c.name}</h1>
        <div className="ui-actions cls-actions">
          <span className="ui-meta">
            코드 <code>{c.code}</code>
          </span>
          <CopyButton text={c.code} />
          {board.length > 0 && (
            <>
              <Link href={`/classes/${c.id}/notes`} className="btn-sm">
                세특 초안
              </Link>
              <Link href={`/classes/${c.id}/seteuk`} className="btn-sm">
                기록으로 세특 쓰기
              </Link>
            </>
          )}
          {!c.archived_at && (
            <form action={toggleClass.bind(null, c.id)}>
              <button type="submit">{live ? "수업 끝" : "수업 시작"}</button>
            </form>
          )}
        </div>
      </div>
      {c.archived_at && (
        <div className="ui-banner" id="ended">
          <span>학년을 끝낸 수업이에요. 기록과 세특은 그대로 볼 수 있어요.</span>
          <form action={archiveClass.bind(null, c.id, false)}>
            <button type="submit" className="btn-sm">
              되살리기
            </button>
          </form>
        </div>
      )}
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
          <div className="cls-start">
            <p className="ui-empty cls-empty">학생이 모둠 관리에서 이 코드를 넣으면 연결돼요</p>
            <p className="cls-code">
              <code>{c.code}</code>
              <CopyButton text={`[${c.name}] 글자리 모둠 화면 ⋯ > 모둠 관리 > 수업에 연결에 이 코드를 넣어 주세요: ${c.code}`} label="학생에게 보낼 말 복사" />
            </p>
          </div>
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
                      <span className="ui-pill">{docsOf.get(t.team_id) ? `보고서 ${docsOf.get(t.team_id)}` : "보고서 없음"}</span>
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

      {loose.length > 0 && !c.archived_at && (
        <section className="ui-sheet" id="loose">
          <div className="ui-sheet-head">
            <h2>
              링크로 들어간 모둠<span className="ui-num">{loose.length}</span>
            </h2>
          </div>
          <ul className="ui-list">
            {loose.map((t) => (
              <li key={t.id} className="ui-row">
                <Link href={`/teams/${t.id}`} className="ui-row-main">
                  <span className="ui-row-title">{t.name}</span>
                </Link>
                <form action={addTeamToClass.bind(null, c.id, t.id)}>
                  <button type="submit" className="btn-sm">
                    이 수업에 넣기
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}

      <OverlapClusters classId={c.id} />

      {reports.some((t) => t.rows.length) && (
        <section className="ui-sheet" id="reports">
          <div className="ui-sheet-head">
            <h2>보고서 한눈에</h2>
            <nav className="ui-tabs tch-filter" aria-label="모둠 거르기">
              <Link href={`/classes/${c.id}#reports`} aria-current={onlyLate ? undefined : "page"}>
                모두 {reports.length}
              </Link>
              <Link href={`/classes/${c.id}?late=1#reports`} aria-current={onlyLate ? "page" : undefined}>
                늦어지는 모둠 {lateTeams}
              </Link>
            </nav>
          </div>
          {shown.length === 0 ? (
            <p className="ui-empty cls-empty">늦어지는 모둠이 없어요</p>
          ) : (
            <div className="acc-table">
              <table className="tch-table">
                <thead>
                  <tr>
                    <th>모둠</th>
                    <th>보고서</th>
                    <th>진행</th>
                    <th>마지막 수정</th>
                    <th>내는 날</th>
                    <th>상태</th>
                    <th>제출</th>
                    <th>피드백</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.flatMap((t) =>
                    (t.rows.length ? t.rows : [null]).map((r, i) => (
                      <tr key={`${t.teamId}-${r?.docId ?? 0}`} className={r?.late ? "is-late" : undefined}>
                        <td className="tch-team">{i === 0 && <Link href={`/teams/${t.teamId}`}>{t.team}</Link>}</td>
                        {r ? (
                          <>
                            <td data-l="보고서">
                              <Link href={`/docs/${r.docId}`}>{r.title}</Link>
                            </td>
                            <td data-l="진행">
                              <span className="tch-prog">
                                {r.of ? (
                                  <span className="ui-meta">{`${r.n}/${r.of}칸`}</span>
                                ) : (
                                  <span className="ui-meta" data-tip="칸 없는 자유 보고서">
                                    {r.chars ? `${r.chars.toLocaleString("ko-KR")}자` : "빈 글"}
                                  </span>
                                )}
                                {r.of > 0 && (
                                  <span className="ui-bar">
                                    <i style={{ width: `${Math.round((r.n / r.of) * 100)}%` }} />
                                  </span>
                                )}
                              </span>
                            </td>
                            <td data-l="마지막 수정">{r.last ? <>{r.idle ? `${r.idle}일 전` : <Time value={r.last} />}</> : "아직 없음"}</td>
                            <td data-l="내는 날">{r.due ? <Dday due={r.due} /> : "-"}</td>
                            <td data-l="상태">
                              {r.stuck ? (
                                <span className="ui-pill is-red">막힌 곳</span>
                              ) : r.late ? (
                                <span className="ui-pill is-hl">늦어짐</span>
                              ) : r.of > 0 && r.n >= r.of ? (
                                <span className="ui-pill is-ok">다 채움</span>
                              ) : null}
                            </td>
                            <td data-l="제출">
                              {sent.has(r.docId) ? (
                                <Link href={`/docs/${r.docId}/submitted`} className="ui-pill is-ok">
                                  <Time value={sent.get(r.docId)!} />
                                </Link>
                              ) : (
                                "-"
                              )}
                            </td>
                            <td data-l="피드백">
                              <Link href={`/classes/${c.id}/feedback/${r.docId}`} className="btn-sm">
                                {r.notes ? `피드백 ${r.notes}` : "피드백 쓰기"}
                              </Link>
                              <FeedbackTrackRate docId={r.docId} />
                            </td>
                          </>
                        ) : (
                          <td colSpan={7}>
                            <span className="ui-pill">보고서 없음</span>
                          </td>
                        )}
                      </tr>
                    )),
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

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

      <section className="ui-sheet" id="school">
        <div className="ui-sheet-head">
          <h2>학교</h2>
        </div>
        <ActionForm action={setClassSchoolAction.bind(null, c.id)} submit="저장" inline fields={[{ name: "school", label: "학교 이름 (다른 AI에 보낼 때 가려요)", value: c.school ?? "", placeholder: "한빛고등학교" }]} />
      </section>

      {!c.archived_at && (
        <section className="ui-sheet" id="year">
          <div className="ui-sheet-head">
            <h2>학년 끝내기</h2>
          </div>
          <form action={archiveClass.bind(null, c.id, true)}>
            <ConfirmSubmit label="학년 끝내기" className="btn-quiet" question={`"${c.name}" 수업을 보관할까요? 수업 목록 아래로 접히고, 이 코드로는 새 모둠이 못 들어와요. 보고서, 피드백, 세특은 그대로 남고 언제든 되살릴 수 있어요.`} />
          </form>
        </section>
      )}
    </main>
  );
}

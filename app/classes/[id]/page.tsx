import Link from "next/link";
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

export default async function ClassPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const c = classFor(Number((await params).id), user.id);
  if (!c) notFound();
  const live = liveSession(c.id);
  const board = classBoard(c.id);
  const past = sessions(c.id);

  return (
    <main>
      <AutoRefresh seconds={live ? 20 : 0} />
      <Link href="/classes" className="crumb">
        수업 목록
      </Link>
      <div className="page-head">
        <div>
          <h1>{c.name}</h1>
          <p className="row">
            수업 코드 <code>{c.code}</code> <CopyButton text={c.code} />
            <span className="muted">모둠 팀장이 모둠 화면에서 이 코드를 넣으면 연결돼요.</span>
          </p>
        </div>
        <form action={toggleClass.bind(null, c.id)}>
          <button type="submit">{live ? "수업 끝" : "수업 시작"}</button>
        </form>
      </div>
      {live && (
        <p className="banner">
          <Time value={live.started_at} />에 수업을 시작했어요. 지금 쓰는 글자는 수업 중 작성으로 셉니다. (20초마다 새로 고침)
        </p>
      )}

      <section className="card">
        <h2>모둠 {board.length}개</h2>
        {board.length === 0 ? (
          <p className="empty">아직 연결된 모둠이 없어요.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>모둠</th>
                <th>어디까지</th>
                <th>빈 곳</th>
                <th>내는 날</th>
                <th>지금 쓰는 사람</th>
                <th>서로 평가</th>
              </tr>
            </thead>
            <tbody>
              {board.map((t) => {
                const p = teamProgress(t.team_id);
                const peer = peerReport(t.team_id);
                return (
                  <tr key={t.team_id}>
                    <td>
                      <Link href={`/teams/${t.team_id}`}>{t.team}</Link>
                    </td>
                    <td>
                      {p.of ? `${p.of}칸 가운데 ${p.n}칸` : "아직 문서 없음"}
                    </td>
                    <td>{p.of ? `${p.gaps}개` : ""}</td>
                    <td>{p.due && <Dday due={p.due} />}</td>
                    <td>{t.members.filter((m) => m.recent).map((m) => m.name).join(", ")}</td>
                    <td>
                      <Link href={`/teams/${t.team_id}/contrib#peer`}>
                        {peer.gave}/{peer.total}명 냄
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      {board.length > 0 && (
        <section className="card">
          <h2>사람마다 쓴 글자</h2>
          <p className="muted">글자 수가 많다고 기여가 큰 건 아니에요. 무엇을 했는지는 기여도 보고서에 있어요.</p>
          <table>
            <thead>
              <tr>
                <th>모둠</th>
                <th>이름</th>
                <th>수업 중 쓴 글자</th>
                <th>수업 밖에서 쓴 글자</th>
                <th>AI가 쓴 글자</th>
                <th>지금</th>
              </tr>
            </thead>
            <tbody>
              {board.flatMap((t) =>
                t.members.map((m, i) => (
                  <tr key={`${t.team_id}-${m.id}`}>
                    <td>
                      {i === 0 && (
                        <>
                          <Link href={`/teams/${t.team_id}`}>{t.team}</Link> (
                          <Link href={`/teams/${t.team_id}/contrib`}>기여도</Link>)
                        </>
                      )}
                    </td>
                    <td>{m.name}</td>
                    <td>{m.inClass.toLocaleString()}</td>
                    <td>{m.outside.toLocaleString()}</td>
                    <td>{m.ai.toLocaleString()}</td>
                    <td>{m.recent ? "쓰는 중" : ""}</td>
                  </tr>
                )),
              )}
            </tbody>
          </table>
        </section>
      )}

      <section className="card">
        <h2>수업 기록</h2>
        {past.length === 0 ? (
          <p className="empty">아직 수업을 시작한 적이 없어요.</p>
        ) : (
          <ul className="timeline">
            {past.map((s) => (
              <li key={s.id}>
                <Time value={s.started_at} /> ~ {s.ended_at ? <Time value={s.ended_at} /> : "진행 중"}
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}

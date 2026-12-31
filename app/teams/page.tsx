import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { listMembers, listTeams, roleIn } from "@/lib/teams";
import { hasPass } from "@/lib/plan";
import { daysTo, myTasks, taskStats } from "@/lib/tasks";
import { teamProgress, todosOf } from "@/lib/next";
import { endedClasses, myClasses } from "@/lib/classes";
import ActionForm from "@/components/ActionForm";
import Carry from "@/components/Carry";
import InstallApp from "@/components/InstallApp";
import Dday from "@/components/Dday";
import Now from "@/components/Now";
import HomeStart from "@/components/HomeStart";
import Avatar, { teamColors } from "@/components/Avatar";
import { createTeam, joinTeam, newClass, toggleTask } from "../actions";

export const dynamic = "force-dynamic";

export default async function TeamsPage() {
  const user = await requireUser();
  const every = listTeams(user.id);
  const teams = every.filter((t) => !t.archived_at);
  const ended = every.filter((t) => t.archived_at); // 학년을 끝낸 모둠: 아래에 접어 둔다
  const mine = myTasks(user.id).filter((t) => (!t.due || daysTo(t.due) > 0) && !ended.some((e) => e.id === t.team_id)); // 오늘까지인 일은 위 오늘 할 일에 (components/Now.tsx)
  const [top, ...rest] = teams.filter((t) => roleIn(t.id, user.id) !== "teacher").flatMap((t) => todosOf(t.id, user.id, 5)).sort((a, b) => a.order - b.order);
  const myCls = myClasses(user.id);
  const classes = myCls.length > 0;
  const team = teams.some((t) => roleIn(t.id, user.id) !== "teacher");
  const teach = classes || endedClasses(user.id).length > 0 || teams.some((t) => roleIn(t.id, user.id) === "teacher" && !t.archived_at); // 학생이 보낸 선생님 링크로만 들어온 선생님도
  const join = (
    <section className="home-join" id="join" aria-labelledby="join-h">
      <h2 id="join-h">코드로 들어가기</h2>
      <ActionForm action={joinTeam.bind(null, "")} submit="참여하기" inline fields={[{ name: "code", label: "초대 코드", required: true, placeholder: "초대 코드" }]} />
    </section>
  );

  return (
    <main className="ui-page is-narrow home">
      {teach && !team ? (
        // 선생님: 모둠 만들기 칸 대신 내 수업
        <>
          <section className="home-start" aria-labelledby="start-h">
            <h1 id="start-h">{classes ? `${user.name}님, 오늘 수업` : `${user.name}님, 수업부터 만들어요`}</h1>
          </section>
          {!classes && (
            <section className="ui-sheet cls-sheet" style={{ marginBottom: 24 }}>
              <ActionForm action={newClass} submit="수업 만들기" inline fields={[{ name: "name", label: "첫 수업 이름", placeholder: "2학년 3반 과학", required: true }]} />
            </section>
          )}
          {classes && (
          <section className="ui-sheet" style={{ marginBottom: 24 }}>
            <ul className="ui-list">
              {myCls.map((c) => (
                <li key={c.id}>
                  <Link href={`/classes/${c.id}`} className="ui-row">
                    <span className="ui-row-main">
                      <span className="ui-row-title">{c.name}</span>
                      <span className="ui-row-meta">모둠 {c.teams}개, 코드 {c.code}</span>
                    </span>
                    {!!c.live && <span className="ui-pill is-hl">수업 중</span>}
                  </Link>
                </li>
              ))}
            </ul>
            <p className="home-links">
              <Link href="/classes" className="btn-sm">
                수업 더 만들기
              </Link>
            </p>
          </section>
          )}
        </>
      ) : (
        <HomeStart name={user.name} team={team} />
      )}
      {teach && team && (
        <p className="home-links">
          <Link href="/classes">수업</Link>
        </p>
      )}
      {!teach && !team && (
        <p className="home-links">
          <Link href="/classes" className="btn-sm">
            선생님은 수업 만들기
          </Link>
        </p>
      )}
      {!team && join}

      <Carry />
      <InstallApp />
      <Now todo={top} me={user.id} />

      {(mine.length > 0 || rest.length > 0) && (
        <section className="ui-sheet">
          <div className="ui-sheet-head">
            <h2>
              내 할 일<span className="ui-num">{mine.length + Math.min(rest.length, 3)}</span>
            </h2>
          </div>
          <ul className="ui-list">
            {mine.map((t) => (
              <li key={t.id} className="ui-row">
                <form action={toggleTask.bind(null, t.team_id, t.id)}>
                  <button type="submit" className="check-btn" aria-label={`${t.title} 끝내기`} />
                </form>
                <Link href={`/teams/${t.team_id}`} className="ui-row-main">
                  <span className="ui-row-title">{t.title}</span>
                  <span className="ui-row-meta">{t.team}</span>
                </Link>
                {t.due && <Dday due={t.due} />}
              </li>
            ))}
            {rest.slice(0, 3).map((t) => (
              <li key={t.id} className="ui-row">
                <Link href={t.href} className="ui-row-main">
                  <span className="ui-row-title">{t.head}</span>
                  <span className="ui-row-meta">{t.from}</span>
                </Link>
                {t.due && <Dday due={t.due} />}
              </li>
            ))}
          </ul>
        </section>
      )}

      {teams.length > 0 && (
      <section className="ui-sheet">
        <div className="ui-sheet-head">
          <h2>
            모둠<span className="ui-num">{teams.length}</span>
          </h2>
        </div>
          <ul className="ui-list">
            {teams.map((t) => {
              const members = listMembers(t.id).filter((m) => m.role !== "teacher");
              const s = taskStats(t.id);
              const p = teamProgress(t.id);
              const due = [s.next, p.due].filter(Boolean).sort()[0];
              const meta = [
                t.owner_id === user.id && "모둠장",
                `${t.member_count}명`,
                p.of ? `${p.n}/${p.of}칸` : `보고서 ${t.doc_count}`,
                s.total > 0 && `할 일 ${s.done}/${s.total}`,
              ].filter(Boolean);
              return (
                <li key={t.id} style={teamColors(members.map((m) => m.name))}>
                  <Link href={`/teams/${t.id}`} className="ui-row home-team">
                    <span className="avatars">
                      {members.slice(0, 4).map((m) => (
                        <Avatar key={m.id} name={m.name} />
                      ))}
                    </span>
                    <span className="ui-row-main">
                      <span className="ui-row-title">{t.name}</span>
                      <span className="ui-row-meta">{meta.join(", ")}</span>
                    </span>
                    <span className="ui-row-end">
                      {hasPass(t.id) && <span className="ui-pill is-ai">패스</span>}
                      {due && <Dday due={due} />}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
      </section>
      )}

      {ended.length > 0 && (
        <details className="home-more" id="ended">
          <summary>끝낸 학년 {ended.length}</summary>
          <ul className="ui-list">
            {ended.map((t) => (
              <li key={t.id}>
                <Link href={`/teams/${t.id}`} className="ui-row">
                  <span className="ui-row-main">
                    <span className="ui-row-title">{t.name}</span>
                    <span className="ui-row-meta">보고서 {t.doc_count}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </details>
      )}

      {team && (
        <details className="home-more">
          <summary>새 모둠, 코드로 들어가기</summary>
          <section className="home-join" id="new" aria-labelledby="new-h">
            <h2 id="new-h">새 모둠</h2>
            <ActionForm
              action={createTeam}
              submit="모둠 만들기"
              fields={[
                { name: "name", label: "모둠 이름", required: true, placeholder: "2학년 3반 과학 1모둠" },
                { name: "description", label: "탐구 주제 (선택)", textarea: true },
              ]}
            />
          </section>
          {join}
        </details>
      )}
    </main>
  );
}

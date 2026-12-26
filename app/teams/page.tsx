import Link from "next/link";
import { CalendarClock, FileText, Users } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { listMembers, listTeams, roleIn } from "@/lib/teams";
import { hasPass } from "@/lib/plan";
import { dday, myTasks, taskStats } from "@/lib/tasks";
import { teamProgress, todosOf } from "@/lib/next";
import ActionForm from "@/components/ActionForm";
import Carry from "@/components/Carry";
import InstallApp from "@/components/InstallApp";
import Dday from "@/components/Dday";
import Now from "@/components/Now";
import Logo from "@/components/Logo";
import Avatar, { memberColor, teamColors } from "@/components/Avatar";
import Time from "@/components/Time";
import { createTeam, joinTeam, toggleTask } from "../actions";

export const dynamic = "force-dynamic";

export default async function TeamsPage() {
  const user = await requireUser();
  const teams = listTeams(user.id);
  const mine = myTasks(user.id);
  const soon = mine.find((t) => t.due);
  const todos = teams.filter((t) => roleIn(t.id, user.id) !== "teacher").flatMap((t) => todosOf(t.id, user.id, 5)).sort((a, b) => a.order - b.order);

  return (
    <main>
      <div className="page-head">
        <div>
          <h1>내 모둠</h1>
          <p>
            {user.name}님,{" "}
            {teams.length === 0
              ? "아직 모둠이 없어요. 모둠을 만들거나, 받은 초대 링크를 누르세요."
              : mine.length === 0
                ? `모둠 ${teams.length}개를 하고 있어요.`
                : `맡은 할 일이 ${mine.length}개 남았어요${soon ? `. 가장 가까운 마감은 ${dday(soon.due!)}예요` : ""}.`}
          </p>
        </div>
        {teams.length > 0 && (
          <div className="row">
            <Link href="/me/record" className="btn">
              내 활동 모음
            </Link>
          </div>
        )}
      </div>

      <Carry />
      <InstallApp />
      <Now todos={todos} />
      <div className="workspace">
        <div className="stack">
          {mine.length > 0 && (
            <section className="card">
              <div className="card-head">
                <h2>내가 맡은 할 일</h2>
                <small>{mine.length}개</small>
              </div>
              <ul className="list tasks">
                {mine.map((t) => (
                  <li key={t.id}>
                    <form action={toggleTask.bind(null, t.team_id, t.id)}>
                      <button type="submit" className="check-btn" aria-label={`${t.title} 끝내기`} />
                    </form>
                    <span className="grow task-title">
                      {t.title}
                      <Link href={`/teams/${t.team_id}`} className="who-chip">
                        {t.team}
                      </Link>
                    </span>
                    {t.due && <Dday due={t.due} />}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {teams.length === 0 ? (
            <section className="card empty-teams">
              <Logo size={72} word={false} />
              <h2>참여한 모둠이 없어요</h2>
              <p className="muted">
                모둠을 만들고 초대 링크를 단톡방에 보내면 친구들이 눌러서 바로 들어와요. 초대 코드를 받았다면 아래 칸에 넣으세요.
              </p>
            </section>
          ) : (
            <ul className="team-grid">
              {teams.map((t) => {
                const members = listMembers(t.id).filter((m) => m.role !== "teacher");
                const s = taskStats(t.id);
                const p = teamProgress(t.id);
                const due = [s.next, p.due].filter(Boolean).sort()[0];
                return (
                  <li key={t.id} style={teamColors(members.map((m) => m.name))}>
                    <Link href={`/teams/${t.id}`} className="card team-card">
                      <span className="team-stripe" aria-hidden>
                        {members.slice(0, 6).map((m) => (
                          <i key={m.id} style={{ background: memberColor(m.name) }} />
                        ))}
                      </span>
                      <div className="row">
                        <h3>{t.name}</h3>
                        <span className="spacer" />
                        {t.owner_id === user.id && <span className="badge">팀장</span>}
                        {hasPass(t.id) && <span className="badge badge-pass">패스</span>}
                      </div>
                      {t.description && <p>{t.description}</p>}
                      <div className="team-progress">
                        <div className="row">
                          <small>{p.of ? `칸 ${p.n}/${p.of} 채움` : t.doc_count ? "문서 쓰는 중" : "아직 문서 없음"}</small>
                          {s.total > 0 && (
                            <small>
                              할 일 {s.done}/{s.total}
                            </small>
                          )}
                          <span className="spacer" />
                          {due && <Dday due={due} />}
                        </div>
                        <span className="bar" aria-hidden>
                          <span style={{ width: `${p.of ? Math.round((p.n / p.of) * 100) : 0}%` }} />
                        </span>
                      </div>
                      <div className="foot row">
                        <span className="avatars">
                          {members.slice(0, 5).map((m) => (
                            <Avatar key={m.id} name={m.name} />
                          ))}
                        </span>
                        <span className="team-meta">
                          <Users size={13} aria-hidden /> {t.member_count}
                          <FileText size={13} aria-hidden /> {t.doc_count}
                        </span>
                        <span className="spacer" />
                        {t.last_at && (
                          <small className="team-last">
                            <CalendarClock size={13} aria-hidden /> <Time value={t.last_at} />
                          </small>
                        )}
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <aside className="rail">
          <section className="card">
            <h2>새 모둠 만들기</h2>
            <ActionForm
              action={createTeam}
              submit="모둠 만들기"
              fields={[
                { name: "name", label: "모둠 이름 (예: 2학년 3반 과학 1모둠)", required: true },
                { name: "description", label: "탐구 주제 (선택)", textarea: true },
              ]}
            />
          </section>
          <section className="card">
            <h2>초대 코드로 들어가기</h2>
            <ActionForm action={joinTeam.bind(null, "")} submit="참여하기" fields={[{ name: "code", label: "초대 코드", required: true }]} />
          </section>
        </aside>
      </div>
    </main>
  );
}

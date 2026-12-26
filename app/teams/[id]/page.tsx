import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { all } from "@/lib/db";
import { getTeamFor, listMembers, roleIn, teacherCode } from "@/lib/teams";
import { listFiles } from "@/lib/files";
import { recentMessages } from "@/lib/messages";
import { docText, listDocs } from "@/lib/docs";
import HeadSky from "@/components/HeadSky";
import { addTask, createDoc, linkClass, removeTask, toggleTask } from "@/app/actions";
import { dday, listTasks } from "@/lib/tasks";
import { progressOf, todosOf } from "@/lib/next";
import { classOfTeam, liveSession } from "@/lib/classes";
import { IMPORT_ACCEPT } from "@/lib/importDoc";
import ActionForm from "@/components/ActionForm";
import Carry from "@/components/Carry";
import Chat from "@/components/Chat";
import FilePanel from "@/components/FilePanel";
import InviteLink from "@/components/InviteLink";
import CopyButton from "@/components/CopyButton";
import Time from "@/components/Time";
import Avatar from "@/components/Avatar";
import { limitsFor, passOf } from "@/lib/plan";
import { KINDS, kindOf } from "@/lib/templates";
import Presence from "@/components/Presence";
import PokeButton from "@/components/PokeButton";
import Dday from "@/components/Dday";
import Now from "@/components/Now";
import Stars from "@/components/Stars";
import HeadIcon from "@/components/HeadIcon";
import { quoted } from "@/lib/josa";
import { upcomingMeets } from "@/lib/meet";
import { whenLabel } from "@/lib/when";
import { Activity, CalendarClock, Check, FileText, ListChecks, Orbit, BarChart3, Users, X } from "lucide-react";

export const dynamic = "force-dynamic";

const ACTIVITY_LABEL: Record<string, (d: string) => string> = {
  "team.create": (d) => `모둠 ${quoted(d, "을")} 만들었어요`,
  "team.join": () => "모둠에 참여했어요",
  "team.leave": () => "모둠에서 나갔어요",
  "team.kick": (d) => `${d}님을 내보냈어요`,
  "team.owner": (d) => `${d}님에게 팀장을 넘겼어요`,
  "file.upload": (d) => `파일 ${quoted(d, "을")} 올렸어요`,
  "file.delete": (d) => `파일 ${quoted(d, "을")} 삭제했어요`,
  "doc.create": (d) => `문서 ${quoted(d, "을")} 만들었어요`,
  comment: (d) => `문서 "${d}"에 댓글을 달았어요`,
  "ai.comment": (d) => `(AI) 문서 "${d}"에 댓글을 달았어요`,
  "ai.suggest": (d) => `(AI) 문서 "${d}"에 수정을 제안했어요`,
  "pass.buy": () => "모둠 패스를 샀어요",
  "pass.refund": () => "모둠 패스를 환불했어요",
  "pass.ref": (d) => `추천 코드로 ${d}일을 더 받았어요`,
  "class.link": (d) => `수업 "${d}"에 연결했어요`,
  "teacher.comment": (d) => `(선생님) 문서 "${d}"에 피드백을 남겼어요`,
  "deck.make": (d) => `"${d}" 발표를 만들었어요`,
  "doc.rename": (d) => `문서 이름을 ${quoted(d, "으로")} 바꿨어요`,
  "doc.delete": (d) => `문서 ${quoted(d, "을")} 지웠어요`,
  "doc.draft": (d) => `문서 "${d}"에 다른 AI가 써 준 글을 넣었어요`,
  "doc.restore": (d) => `문서 ${quoted(d, "을")} 예전 버전으로 되돌렸어요`,
  "task.add": (d) => `할 일 ${quoted(d, "을")} 만들었어요`,
  "task.done": (d) => `할 일 ${quoted(d, "을")} 끝냈어요`,
  "task.did": (d) => `앱 밖에서 한 일을 적었어요: ${d}`,
};

export default async function TeamPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ paid?: string }>;
}) {
  const user = await requireUser();
  const team = getTeamFor(Number((await params).id), user.id);
  if (!team) notFound();

  const members = listMembers(team.id);
  const tasks = listTasks(team.id);
  const next = tasks.find((t) => !t.done && t.due);
  const klass = classOfTeam(team.id);
  const live = klass ? liveSession(klass.id) : null;
  const files = listFiles(team.id);
  const docs = listDocs(team.id);
  const messages = recentMessages(team.id);
  const activity = all<{ id: number; kind: string; detail: string; created_at: string; user_name: string }>(
    `SELECT a.id, a.kind, a.created_at, u.name AS user_name,
            CASE WHEN a.kind IN ('team.kick', 'team.owner') THEN (SELECT name FROM users WHERE id = a.detail) ELSE a.detail END detail
     FROM activity a
     JOIN users u ON u.id = a.user_id WHERE a.team_id = ? ORDER BY a.id DESC LIMIT 30`,
    team.id,
  );
  const msgCounts = new Map(
    all<{ user_id: number; n: number }>(
      "SELECT user_id, COUNT(*) AS n FROM messages WHERE team_id = ? GROUP BY user_id",
      team.id,
    ).map((r) => [r.user_id, r.n]),
  );
  const isOwner = team.owner_id === user.id;
  const teacher = roleIn(team.id, user.id) === "teacher";
  const pass = passOf(team.id);
  const tcode = isOwner && pass.active ? teacherCode(team) : null;
  const justPaid = (await searchParams).paid === "1";
  const openTasks = tasks.filter((t) => !t.done).length;
  const students = members.filter((m) => m.role !== "teacher").length;
  const steps = [
    { label: "친구 초대하기", done: students > 1, href: "#members", hint: "아래 초대 링크를 단톡방에 보내세요. 누르면 바로 들어와요." },
    { label: "할 일 나누기", done: tasks.length > 0, href: "#tasks", hint: "누가 무엇을 언제까지 할지 적어요. 맡은 사람에게 알림이 가요." },
    { label: "첫 문서 만들기", done: docs.length > 0, href: "#docs", hint: "탐구 보고서를 고르면 쓸 칸이 미리 들어가요." },
    { label: "채팅으로 인사하기", done: messages.length > 0, href: "#chat", hint: "@이름으로 부르면 그 친구에게 알림이 가요." },
  ];
  const meet = upcomingMeets(team.id)[0];
  const until = pass.expires_at ? new Date(pass.expires_at).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul" }) : "";

  return (
    <main>
      <Link href="/teams" className="crumb">
        내 모둠
      </Link>
      <div className="page-head">
        <div>
          <h1>{team.name}</h1>
          {team.description && <p>{team.description}</p>}
          <div className="crew" aria-label="모둠원">
            {members
              .filter((m) => m.role !== "teacher")
              .map((m) => (
                <span key={m.id}>
                  <Avatar name={m.name} /> {m.name}
                </span>
              ))}
          </div>
        </div>
        <HeadSky text={docs.map((d) => `${d.title}\n${docText(d.id)}`).join("\n")} />
        <div className="row">
          <Presence teamId={team.id} meId={user.id} />
          {pass.active ? (
            <Link href={`/teams/${team.id}/pass`} className="badge badge-pass" style={{ textDecoration: "none" }}>
              모둠 패스 {until}까지
            </Link>
          ) : (
            !teacher && (
              <Link href={`/teams/${team.id}/pass`} className="btn btn-sm">
                모둠 패스
              </Link>
            )
          )}
          <Link href={`/teams/${team.id}/map`} className="btn space-btn">
            <Orbit size={16} aria-hidden /> 키워드 우주
          </Link>
          <Link href={`/teams/${team.id}/contrib`} className="btn">
            <BarChart3 size={16} aria-hidden /> 기여도 보고서
          </Link>
          <Link href={`/teams/${team.id}/meet`} className="btn">
            <CalendarClock size={16} aria-hidden /> 모일 시간
          </Link>
        </div>
      </div>
      {meet && (
        <p className="banner">
          다음 모임: {whenLabel(meet.day, meet.from, meet.to)}
          {meet.place && `, ${meet.place}`} <Link href={`/teams/${team.id}/meet`}>모일 시간</Link>
        </p>
      )}
      {justPaid && pass.active && (
        <p className="banner">결제가 끝났어요. 이 모둠은 {until}까지 모둠 패스를 써요.</p>
      )}
      {teacher && <p className="banner">선생님 보기 화면이에요. 읽기만 할 수 있어요.</p>}

      <nav className="jump" aria-label="이 화면 바로가기">
        <a href="#tasks">
          할 일{openTasks > 0 && <b>{openTasks}</b>}
        </a>
        <a href="#docs">문서</a>
        <a href="#chat">채팅</a>
        <a href="#files">자료실</a>
        <a href="#members">모둠원</a>
        <a href="#activity">활동 기록</a>
      </nav>

      {!teacher && <Carry teamId={team.id} />}
      {!teacher && <Now todos={todosOf(team.id, user.id)} />}
      {!teacher && docs.length === 0 && steps.some((x) => !x.done) && (
        <section className="card onboard" aria-label="시작하기">
          <div className="card-head">
            <h2>시작하기</h2>
            <small>
              {steps.filter((x) => x.done).length}/{steps.length} 끝남
            </small>
          </div>
          <ol>
            {steps.map((x) => (
              <li key={x.label} className={x.done ? "done" : ""}>
                <span className="check" aria-hidden>
                  {x.done ? "✓" : ""}
                </span>
                <span>
                  {x.done ? <s>{x.label}</s> : <a href={x.href}>{x.label}</a>}
                  {!x.done && <small>{x.hint}</small>}
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}

      <div className="workspace">
        <div className="stack">
          <section className="card" id="tasks">
            <div className="card-head">
              <h2><HeadIcon icon={ListChecks} color="#ff4d8d" />할 일</h2>
              <small>
                {tasks.filter((t) => t.done).length}/{tasks.length} 끝남
                {next && ` · 가장 가까운 마감 ${dday(next.due!)}`}
              </small>
            </div>
            {tasks.length === 0 ? (
              <p className="empty">{teacher ? "아직 할 일을 나누지 않았어요." : "누가 무엇을 언제까지 할지 적어 두세요. 끝낸 할 일은 기여도 보고서에 들어가요."}</p>
            ) : (
              <ul className="list tasks">
                {tasks.map((t) => (
                  <li key={t.id} className={t.done ? "done" : ""}>
                    {!teacher ? (
                      <form action={toggleTask.bind(null, team.id, t.id)}>
                        <button type="submit" className="check-btn" aria-label={t.done ? `${t.title} 다시 열기` : `${t.title} 끝내기`}>
                          {t.done ? <Check size={14} strokeWidth={3} aria-hidden /> : null}
                        </button>
                      </form>
                    ) : (
                      <span className={t.done ? "check-btn on" : "check-btn"} aria-hidden>
                        {t.done ? <Check size={14} strokeWidth={3} /> : null}
                      </span>
                    )}
                    <span className="grow task-title">
                      {t.done ? <s>{t.title}</s> : t.title}
                      <small className="who-chip">{t.assignee ?? "담당 없음"}</small>
                    </span>
                    {t.due && !t.done && <Dday due={t.due} />}
                    {!teacher && (
                      <form action={removeTask.bind(null, team.id, t.id)}>
                        <button type="submit" className="icon-btn" aria-label={`${t.title} 지우기`}>
                          <X size={16} aria-hidden />
                        </button>
                      </form>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {!teacher && (
              <div style={{ marginTop: 14 }}>
                <ActionForm
                  action={addTask.bind(null, team.id)}
                  submit="할 일 추가"
                  inline
                  fields={[
                    { name: "title", label: "할 일", required: true, placeholder: "예: 결과 칸 쓰기, 실험 사진 올리기" },
                    {
                      name: "assignee",
                      label: "맡을 사람",
                      options: [["", "정하지 않음"], ...members.filter((m) => m.role !== "teacher").map((m) => [String(m.id), m.name] as [string, string])],
                    },
                    { name: "due", label: "마감일", type: "date" },
                  ]}
                />
                <small className="field-hint">
                  실험이나 조사처럼 앱 밖에서 이미 한 일은 <Link href={`/teams/${team.id}/contrib#did`}>기여도 보고서</Link>에 적어 두세요.
                </small>
              </div>
            )}
          </section>

          <section className="card" id="docs">
            <div className="card-head">
              <h2><HeadIcon icon={FileText} color="#3d7bff" />문서</h2>
              <small>{docs.length}개</small>
            </div>
            {docs.length === 0 ? (
              <p className="empty">
                아직 문서가 없어요. 탐구 보고서나 세특 자료처럼 종류를 고르면 쓸 칸이 미리 들어가요.
              </p>
            ) : (
              <ul className="list">
                {docs.map((d, i) => (
                  <li key={d.id}>
                    <span className="icon" aria-hidden />
                    <div className="grow">
                      <Link href={`/docs/${d.id}`} className="title">
                        {d.title}
                      </Link>
                      <small>
                        {kindOf(d.kind).label}, {d.creator_name}, 마지막 수정 <Time value={d.updated_at} />
                      </small>
                      {i < 20 && <Stars is={progressOf(d)} />}
                    </div>
                    {d.due && <Dday due={d.due} />}
                  </li>
                ))}
              </ul>
            )}
            {!teacher && (
              <div style={{ marginTop: 14 }}>
                <ActionForm
                  action={createDoc.bind(null, team.id)}
                  submit="새 문서"
                  inline
                  fields={[
                    { name: "kind", label: "종류", options: KINDS.map((k) => [k.id, k.label]) },
                    { name: "title", label: "문서 제목", required: true },
                    { name: "day", label: "내는 날 (선택)", type: "date" },
                    { name: "file", label: "가져오기 (선택: 구글 문서·한글에서 받은 .docx/.hwpx/.txt)", type: "file", accept: IMPORT_ACCEPT },
                  ]}
                />
              </div>
            )}
          </section>

          <div id="files">
          <FilePanel
            teamId={team.id}
            meId={user.id}
            isOwner={isOwner}
            files={files}
            readOnly={teacher}
            maxMB={limitsFor(team.id).fileMB}
          />
          </div>

          <section className="card" id="activity">
            <h2><HeadIcon icon={Activity} color="#12b5cb" />활동 기록</h2>
            {activity.length === 0 ? (
              <p className="empty">기록이 없어요.</p>
            ) : (
              <ul className="timeline">
                {activity.map((a) => (
                  <li key={a.id}>
                    <b>{a.user_name}</b> {(ACTIVITY_LABEL[a.kind] ?? (() => a.kind))(a.detail)}{" "}
                    <small>
                      <Time value={a.created_at} />
                    </small>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="rail">
          <div id="chat">
            <Chat
              teamId={team.id}
              meId={user.id}
              initial={messages}
              readOnly={teacher}
              names={members.filter((m) => m.id !== user.id).map((m) => m.name)}
            />
          </div>

          <section className="card" id="members">
            <div className="card-head">
              <h2><HeadIcon icon={Users} color="#ff7a3d" />모둠원 {members.length}명</h2>
              <Link href={`/teams/${team.id}/manage`}>{isOwner ? "모둠 관리" : "나가기"}</Link>
            </div>
            <ul className="list">
              {members.map((m) => (
                <li key={m.id}>
                  <Avatar name={m.name} />
                  <span className="grow">
                    {m.name}
                    {m.role === "owner" && <span className="badge badge-brand role-badge">팀장</span>}
                    {m.role === "teacher" && <span className="badge badge-teacher role-badge">선생님</span>}
                  </span>
                  {!teacher && m.role !== "teacher" && m.id !== user.id && <PokeButton teamId={team.id} to={m.id} name={m.name} />}
                  {m.role !== "teacher" && <small>채팅 {msgCounts.get(m.id) ?? 0}</small>}
                </li>
              ))}
            </ul>
            {!teacher && (
              <div style={{ marginTop: 14 }}>
                <p className="row">
                  <InviteLink code={team.invite_code} team={team.name} />
                </p>
                <p className="muted" style={{ marginBottom: 6 }}>
                  친구 초대 코드
                </p>
                <p className="row">
                  <code>{team.invite_code}</code> <CopyButton text={team.invite_code} />
                </p>
              </div>
            )}
            {tcode && (
              <div style={{ marginTop: 14 }}>
                <p className="row">
                  <InviteLink code={tcode} team={team.name} teacher />
                </p>
                <p className="muted" style={{ marginBottom: 6 }}>
                  선생님 초대 코드 (읽고 댓글만 남길 수 있어요)
                </p>
                <p className="row">
                  <code>{tcode}</code> <CopyButton text={tcode} />
                </p>
              </div>
            )}
            {klass ? (
              <p className="muted" style={{ marginTop: 10 }}>
                수업 <b>{klass.name}</b>에 연결됨.{" "}
                {live ? "지금 수업 중이에요. 이때 쓴 글자는 수업 중 작성으로 세요." : "수업 시간이 아니에요."}
              </p>
            ) : (
              isOwner && (
                <div style={{ marginTop: 14 }}>
                  <ActionForm
                    action={linkClass.bind(null, team.id)}
                    submit="수업에 연결"
                    inline
                    fields={[{ name: "code", label: "선생님께 받은 수업 코드", required: true }]}
                  />
                </div>
              )
            )}
            {isOwner && !pass.active && !klass && (
              <p className="muted" style={{ marginTop: 6 }}>
                선생님께 진행 상황을 보여 주려면 <Link href={`/teams/${team.id}/pass`}>모둠 패스</Link>가 필요해요.
              </p>
            )}
          </section>
        </aside>
      </div>
    </main>
  );
}

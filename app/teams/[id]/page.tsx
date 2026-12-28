import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getTeamFor, listMembers, roleIn, teacherCode } from "@/lib/teams";
import { listFiles } from "@/lib/files";
import { recentMessages } from "@/lib/messages";
import { docText, listDocs } from "@/lib/docs";
import HeadSky from "@/components/HeadSky";
import { createDoc, linkClass, removeTask, toggleTask } from "@/app/actions";
import { listTasks } from "@/lib/tasks";
import { progressOf, todosOf } from "@/lib/next";
import { classOfTeam, liveSession } from "@/lib/classes";
import { IMPORT_ACCEPT } from "@/lib/importDoc";
import ActionForm from "@/components/ActionForm";
import Carry from "@/components/Carry";
import ChatDock from "@/components/ChatDock";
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
import Stars from "@/components/Stars";
import { upcomingMeets } from "@/lib/meet";
import { whenLabel } from "@/lib/when";
import { Check, Orbit, X } from "lucide-react";

export const dynamic = "force-dynamic";

/*
 * 모둠 화면: 들어오면 보고서가 먼저 (문서마다 다음에 할 것과 이어 쓰기), 그 아래 할 일·자료·모둠원.
 * 채팅은 오른쪽에 붙어 있고 휴대폰에서는 아래 단추로 연다. 할 일은 채팅에서 알아서 뽑는다 (lib/chatTask.ts).
 * 누가 언제 뭘 했는지 늘어놓는 기록은 보여 주지 않는다 (기여도 보고서에서 내가 고른 것만).
 */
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
  const crew = members.filter((m) => m.role !== "teacher");
  const tasks = listTasks(team.id);
  const klass = classOfTeam(team.id);
  const live = klass ? liveSession(klass.id) : null;
  const files = listFiles(team.id);
  const docs = listDocs(team.id);
  const messages = recentMessages(team.id);
  const isOwner = team.owner_id === user.id;
  const teacher = roleIn(team.id, user.id) === "teacher";
  const pass = passOf(team.id);
  const tcode = isOwner && pass.active ? teacherCode(team) : null;
  const justPaid = (await searchParams).paid === "1";
  // 문서마다 다음에 할 것 (lib/next.ts). 문서가 아닌 것(친구가 한 일 확인)은 위에 한 줄
  const todos = teacher ? [] : todosOf(team.id, user.id, 40);
  const nextOf = new Map(todos.flatMap((t) => (t.docId ? [[t.docId, t] as const] : [])));
  const did = todos.find((t) => t.id.startsWith("did:"));
  const meet = upcomingMeets(team.id)[0];
  const until = pass.expires_at ? new Date(pass.expires_at).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul" }) : "";
  const newDoc = (
    <ActionForm
      action={createDoc.bind(null, team.id)}
      submit="보고서 만들기"
      fields={[
        { name: "kind", label: "종류", options: KINDS.map((k) => [k.id, k.label]) },
        { name: "title", label: "제목", required: true, placeholder: "예: 콩나물 성장과 빛의 색" },
        { name: "day", label: "내는 날 (선택)", type: "date" },
        {
          name: "file",
          label: "받은 양식 (선택)",
          type: "file",
          accept: IMPORT_ACCEPT,
          hint: "선생님이 준 한글(.hwp, .hwpx)·워드(.docx) 양식을 올리면 그 칸과 안내대로 만들어요. 쓰던 글을 올려도 돼요.",
        },
      ]}
    />
  );

  return (
    <main className="team-page">
      <Link href="/teams" className="crumb">
        내 모둠
      </Link>
      <div className="page-head team-head">
        <div>
          <h1>{team.name}</h1>
          {team.description && <p>{team.description}</p>}
          <div className="crew" aria-label="모둠원">
            {crew.map((m) => (
              <span key={m.id}>
                <Avatar name={m.name} /> {m.name}
              </span>
            ))}
            {!teacher && crew.length < 2 && (
              <span className="crew-invite">
                <InviteLink code={team.invite_code} team={team.name} />
              </span>
            )}
          </div>
          <HeadSky text={docs.map((d) => `${d.title}\n${docText(d.id)}`).join("\n")} skip={members.map((m) => m.name)} />
        </div>
        <div className="row">
          <Presence teamId={team.id} meId={user.id} />
          {/* 글이 생기기 전에는 우주가 비어 있어서 단추도 안 보인다 */}
          {docs.length > 0 && (
            <Link href={`/teams/${team.id}/map`} className="btn space-btn">
              <Orbit size={16} aria-hidden /> 키워드 우주
            </Link>
          )}
        </div>
      </div>
      {/* 가끔 들르는 곳은 글자 한 줄로 */}
      <nav className="team-links" aria-label="이 모둠의 다른 화면">
        <Link href={`/teams/${team.id}/contrib`}>기여도 보고서</Link>
        <Link href={`/teams/${team.id}/meet`}>모일 시간</Link>
        {pass.active ? <Link href={`/teams/${team.id}/pass`}>모둠 패스 {until}까지</Link> : !teacher && <Link href={`/teams/${team.id}/pass`}>모둠 패스</Link>}
        <a href="#members">모둠원·초대</a>
      </nav>
      {meet && (
        <p className="banner">
          다음 모임: {whenLabel(meet.day, meet.from, meet.to)}
          {meet.place && `, ${meet.place}`} <Link href={`/teams/${team.id}/meet`}>모일 시간</Link>
        </p>
      )}
      {justPaid && pass.active && <p className="banner">결제가 끝났어요. 이 모둠은 {until}까지 모둠 패스를 써요.</p>}
      {teacher && <p className="banner">선생님 보기 화면이에요. 읽기만 할 수 있어요.</p>}
      {did && (
        <p className="banner">
          {did.head}. {did.say} <Link href={did.href}>{did.go}</Link>
        </p>
      )}
      {!teacher && <Carry teamId={team.id} />}

      <div className="workspace">
        <div className="stack">
          {/* 보고서: 이 화면의 주인공. 종이 한 장씩 */}
          <section className="docs-zone" id="docs" aria-labelledby="docs-h">
            <div className="card-head">
              <h2 id="docs-h">보고서</h2>
              {docs.length > 0 && <small>{docs.length}개</small>}
            </div>
            {docs.length === 0 && (
              <p className="docs-empty">
                {teacher ? "아직 문서가 없어요." : "첫 보고서를 만들어요. 종류를 고르면 쓸 칸이 미리 들어가고, 받은 양식을 올리면 그 칸대로 만들어요."}
              </p>
            )}
            {docs.length > 0 && (
              <ul className="doc-sheets">
                {docs.map((d, i) => {
                  const t = nextOf.get(d.id);
                  return (
                    <li key={d.id}>
                      <div className="grow">
                        <small className="doc-kind">{kindOf(d.kind).label}</small>
                        <Link href={`/docs/${d.id}`} className="title">
                          {d.title}
                        </Link>
                        {i < 20 && <Stars is={progressOf(d)} />}
                        <small>
                          {d.creator_name}, 마지막 수정 <Time value={d.updated_at} />
                        </small>
                      </div>
                      <div className="doc-go">
                        {d.due && <Dday due={d.due} />}
                        {!teacher && (
                          <Link href={t?.href ?? `/docs/${d.id}`} className={t ? "btn btn-primary" : "btn"} title={t?.say}>
                            {t ? t.head : "열기"}
                          </Link>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            {!teacher &&
              (docs.length === 0 ? (
                <div className="new-doc">{newDoc}</div>
              ) : (
                <details className="new-doc">
                  <summary>새 보고서</summary>
                  {newDoc}
                </details>
              ))}
          </section>

          <section className="card" id="tasks">
            <div className="card-head">
              <h2>할 일</h2>
              {tasks.length > 0 && (
                <small>
                  {tasks.filter((t) => t.done).length}/{tasks.length} 끝남
                </small>
              )}
            </div>
            {tasks.length > 0 && (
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
            <p className="muted task-hint">
              {teacher
                ? tasks.length
                  ? "학생들이 채팅에서 나눈 일이에요."
                  : "아직 나눈 일이 없어요."
                : "채팅에 \u201c내가 금요일까지 결론 쓸게\u201d, \u201c@이름 자료 찾아 줘\u201d처럼 쓰면 누가, 무엇을, 언제까지가 여기 들어와요. \u201c결론 다 썼어\u201d라고 하면 끝낸 일이 돼요."}
            </p>
          </section>

          <div id="files">
            <FilePanel teamId={team.id} meId={user.id} isOwner={isOwner} files={files} readOnly={teacher} maxMB={limitsFor(team.id).fileMB} />
          </div>

          <section className="card" id="members">
            <div className="card-head">
              <h2>모둠원 {members.length}명</h2>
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
        </div>

        <aside className="rail chat-rail" id="chat">
          <ChatDock teamId={team.id} meId={user.id} initial={messages} readOnly={teacher} names={members.filter((m) => m.id !== user.id).map((m) => m.name)} docked />
        </aside>
      </div>
    </main>
  );
}

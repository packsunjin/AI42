import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getTeamFor, roleIn } from "@/lib/teams";
import { listDocs } from "@/lib/docs";
import { createDoc } from "@/app/actions";
import { progressOf, todosOf } from "@/lib/next";
import { IMPORT_ACCEPT } from "@/lib/importDoc";
import ActionForm from "@/components/ActionForm";
import Carry from "@/components/Carry";
import Dday from "@/components/Dday";
import { passOf } from "@/lib/plan";
import { KINDS } from "@/lib/templates";
import { upcomingMeets } from "@/lib/meet";
import { nextMeeting } from "@/lib/meeting";
import { dayLabel, whenLabel } from "@/lib/when";
import { all } from "@/lib/db";
import HashGo from "./HashGo";
import Ago from "./Ago";
import DocRowMenu from "./DocRowMenu";

export const dynamic = "force-dynamic";

/* 보고서 탭: 문서마다 채운 칸과 다음에 할 것. 머리·탭·채팅은 layout.tsx */
export default async function TeamPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ paid?: string }> }) {
  const user = await requireUser();
  const team = getTeamFor(Number((await params).id), user.id);
  if (!team) notFound();

  const docs = listDocs(team.id);
  const role = roleIn(team.id, user.id);
  const teacher = role === "teacher";
  // 문서마다 마지막에 고친 사람 (없으면 만든 사람)
  const editor = new Map(
    all<{ doc_id: number; name: string }>(
      `SELECT e.doc_id, u.name FROM doc_edits e JOIN users u ON u.id = e.user_id
       WHERE e.id IN (SELECT MAX(e2.id) FROM doc_edits e2 JOIN docs d ON d.id = e2.doc_id WHERE d.team_id = ? GROUP BY e2.doc_id)`,
      team.id,
    ).map((x) => [x.doc_id, x.name]),
  );
  const pass = passOf(team.id);
  const justPaid = (await searchParams).paid === "1";
  // 문서마다 다음에 할 것 (lib/next.ts). 문서가 아닌 것(친구가 한 일 확인)은 위에 한 줄
  const todos = teacher ? [] : todosOf(team.id, user.id, 40);
  const nextOf = new Map(todos.flatMap((t) => (t.docId ? [[t.docId, t] as const] : [])));
  const did = todos.find((t) => t.id.startsWith("did:"));
  const meet = upcomingMeets(team.id)[0];
  const meeting = nextMeeting(team.id); // 회의록에 적은 다음 회의 (app/teams/[id]/meetings)
  const until = pass.expires_at ? new Date(pass.expires_at).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul" }) : "";

  // 새 보고서: 누르면 아래에 종류·제목 칸이 펴진다
  const newDoc = !teacher && (
    <details className="new-doc">
      <summary className="btn btn-primary btn-sm">새 보고서</summary>
      <ActionForm
        action={createDoc.bind(null, team.id)}
        submit="보고서 만들기"
        fields={[
          { name: "kind", label: "종류", options: KINDS.map((k) => [k.id, k.label]) },
          { name: "title", label: "제목", required: true, placeholder: "콩나물 성장과 빛의 색" },
          { name: "day", label: "내는 날 (선택)", type: "date" },
          { name: "file", label: "받은 양식 (선택, .hwp .hwpx .docx)", type: "file", accept: IMPORT_ACCEPT },
        ]}
      />
    </details>
  );

  return (
    <>
      <HashGo teamId={team.id} />
      {meet && (
        <p className="ui-banner">
          <span>
            다음 모임 {whenLabel(meet.day, meet.from, meet.to)}
            {meet.place && `, ${meet.place}`}
          </span>
          <Link href={`/teams/${team.id}/meet`}>보기</Link>
        </p>
      )}
      {meeting && !meet && (
        <p className="ui-banner">
          <span>다음 회의 {dayLabel(meeting.next_day)}</span>
          <Link href={`/teams/${team.id}/meetings/${meeting.id}`}>회의록</Link>
        </p>
      )}
      {justPaid && pass.active && <p className="ui-banner">모둠 패스 {until}까지</p>}
      {teacher && <p className="ui-banner">선생님 보기 (읽기 전용)</p>}
      {did && (
        <p className="ui-banner">
          <span>{did.head}</span>
          <Link href={did.href}>{did.go}</Link>
        </p>
      )}
      {!teacher && <Carry teamId={team.id} />}

      <section className="ui-sheet" id="docs" aria-labelledby="docs-h">
        {docs.length > 0 && (
          <div className="ui-sheet-head docs-head">
            <h2 id="docs-h">
              보고서<span className="ui-num">{docs.length}</span>
            </h2>
            <span className="docs-head-end">
              <Link href={`/teams/${team.id}/meetings`} className="btn btn-sm mtg-link">
                회의록
              </Link>
              {newDoc}
            </span>
          </div>
        )}
        {docs.length === 0 ? (
          <div className="ui-empty docs-empty">
            <p id="docs-h">아직 보고서가 없어요.</p>
            {newDoc}
            <Link href={`/teams/${team.id}/meetings`} className="btn btn-sm mtg-link">
              회의록
            </Link>
          </div>
        ) : (
          <ul className="ui-list doc-rows">
            {docs.map((d, i) => {
              const t = nextOf.get(d.id);
              const p = i < 20 ? progressOf(d) : null;
              return (
                <li key={d.id} className="ui-row">
                  <div className="ui-row-main">
                    <Link href={`/docs/${d.id}`} className="ui-row-title">
                      {d.title}
                    </Link>
                    <span className="ui-row-meta doc-meta">
                      {p && p.of > 0 && (
                        <span className="doc-prog">
                          <span className="ui-bar" aria-hidden>
                            <i style={{ width: `${(p.n / p.of) * 100}%` }} />
                          </span>
                          {p.n}/{p.of}칸
                        </span>
                      )}
                      <span>
                        {editor.get(d.id) ?? d.creator_name}, <Ago value={d.updated_at} />
                      </span>
                    </span>
                  </div>
                  <div className="ui-row-end">
                    {d.due && <Dday due={d.due} />}
                    {!teacher && (
                      <Link href={t?.href ?? `/docs/${d.id}`} className="btn btn-sm doc-go">
                        {t ? t.head : "열기"}
                      </Link>
                    )}
                    {!teacher && d.creator_id !== user.id && <Link href={`/docs/${d.id}/peer`} className="btn btn-sm doc-peer">친구 읽기</Link>}
                    {!teacher && <DocRowMenu id={d.id} title={d.title} canDelete={role === "owner" || d.creator_id === user.id} />}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getTeamFor } from "@/lib/teams";
import { hasPass } from "@/lib/plan";
import { COLUMNS, summarySentence, teamReport } from "@/lib/contrib";
import PrintButton from "@/components/PrintButton";
import Avatar, { memberColor } from "@/components/Avatar";

export const dynamic = "force-dynamic";

export default async function ContribPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const team = getTeamFor(Number((await params).id), user.id);
  if (!team) notFound();
  const report = teamReport(team.id);
  const today = new Date().toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul" });
  const pass = hasPass(team.id);
  const total = (k: "inserted" | "aiInserted" | "comments" | "messages") => report.reduce((n, r) => n + r[k], 0);

  return (
    <main>
      <Link href={`/teams/${team.id}`} className="crumb no-print">
        {team.name}
      </Link>
      <div className="page-head">
        <div>
          <h1>{team.name} 기여도 보고서</h1>
          <p>{today} 기준, 앱에 남은 기록으로 자동으로 셌어요.</p>
        </div>
        <div className="row no-print">
          {pass ? (
            <>
              <PrintButton />
              <a href={`/api/teams/${team.id}/report`} className="btn">
                CSV(엑셀)로 받기
              </a>
            </>
          ) : (
            <Link href={`/teams/${team.id}/pass`} className="btn">
              인쇄·CSV는 모둠 패스로 열려요
            </Link>
          )}
        </div>
      </div>

      <div className="stats">
        <div>
          <small>모둠원</small>
          <b>{report.length}명</b>
        </div>
        <div>
          <small>직접 쓴 글자</small>
          <b>{total("inserted").toLocaleString()}</b>
        </div>
        <div>
          <small>AI 제안으로 들어간 글자</small>
          <b style={{ color: "var(--ai)" }}>{total("aiInserted").toLocaleString()}</b>
        </div>
        <div>
          <small>댓글과 채팅</small>
          <b>{(total("comments") + total("messages")).toLocaleString()}</b>
        </div>
      </div>

      {(() => {
        const max = Math.max(1, ...report.map((r) => r.inserted + r.aiInserted));
        return (
          <section className="card share-bars" aria-label="모둠원별 쓴 글자">
            <h2>누가 몇 글자를 썼나</h2>
            {report.map((r) => (
              <div key={r.id} className="share-row">
                <span className="share-name">
                  <Avatar name={r.name} /> {r.name}
                </span>
                <span className="share-track">
                  <span style={{ width: `${(r.inserted / max) * 100}%`, background: memberColor(r.name) }} />
                  {r.aiInserted > 0 && <span className="ai" style={{ width: `${(r.aiInserted / max) * 100}%` }} />}
                </span>
                <span className="share-n">
                  {r.inserted.toLocaleString()}자{r.aiInserted > 0 && <small> + AI {r.aiInserted.toLocaleString()}</small>}
                </span>
              </div>
            ))}
          </section>
        );
      })()}

      <p className="muted">
        글자 수가 많다고 기여가 큰 건 아니에요. 자료 조사, 실험, 발표 준비처럼 앱 밖에서 한 일은 세지 못하니 참고용으로만
        쓰세요. AI가 한 일은 사람이 직접 한 일과 따로 셌어요.
      </p>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              {COLUMNS.map(([label]) => (
                <th key={label}>{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {report.map((r) => (
              <tr key={r.id}>
                {COLUMNS.map(([label, get]) => (
                  <td key={label}>{get(r)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 style={{ margin: "32px 0 12px" }}>모둠원별 요약</h2>
      <div className="stack">
        {report.map((r) => (
          <section key={r.id} className="card">
            <h3 className="member-h">
              <Avatar name={r.name} large /> {r.name}
            </h3>
            <p>{summarySentence(r)}</p>
            {r.perDoc.length > 0 && (
              <ul className="list" style={{ marginBottom: 12 }}>
                {r.perDoc.map((d) => (
                  <li key={d.doc_id}>
                    <span className="grow">
                      {d.title}: {d.ins}자 작성, {d.del}자 삭제{d.ai > 0 && `, AI 제안으로 ${d.ai}자`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <h4>날짜별 활동</h4>
            {r.timeline.length === 0 ? (
              <p className="muted">기록이 없어요.</p>
            ) : (
              <ul className="timeline">
                {r.timeline.map((t) => (
                  <li key={t.day}>
                    <b>{t.day}</b>: {t.items.join(" / ")}
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    </main>
  );
}

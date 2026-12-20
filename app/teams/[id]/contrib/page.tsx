import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getTeamFor } from "@/lib/teams";
import { COLUMNS, summarySentence, teamReport } from "@/lib/contrib";
import PrintButton from "@/components/PrintButton";
import Avatar from "@/components/Avatar";

export const dynamic = "force-dynamic";

export default async function ContribPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const team = getTeamFor(Number((await params).id), user.id);
  if (!team) notFound();
  const report = teamReport(team.id);
  const today = new Date().toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul" });

  const total = (k: "inserted" | "aiInserted" | "comments" | "messages") => report.reduce((n, r) => n + r[k], 0);

  return (
    <main>
      <Link href={`/teams/${team.id}`} className="crumb no-print">
        ← 팀으로
      </Link>
      <div className="page-head">
        <div>
          <h1>{team.name} 기여도 보고서</h1>
          <p>{today} 기준</p>
        </div>
        <div className="row no-print">
          <PrintButton />
          <a href={`/api/teams/${team.id}/report`} className="btn">
            CSV(엑셀)로 받기
          </a>
        </div>
      </div>

      <div className="features" style={{ margin: "0 0 20px" }}>
        <div className="card">
          <small>팀원</small>
          <div className="plan">
            <span className="price">{report.length}명</span>
          </div>
        </div>
        <div className="card">
          <small>직접 쓴 글자</small>
          <div className="plan">
            <span className="price">{total("inserted").toLocaleString()}</span>
          </div>
        </div>
        <div className="card">
          <small>AI 제안으로 들어간 글자</small>
          <div className="plan">
            <span className="price" style={{ color: "var(--ai)" }}>
              {total("aiInserted").toLocaleString()}
            </span>
          </div>
        </div>
        <div className="card">
          <small>댓글 · 채팅</small>
          <div className="plan">
            <span className="price">{(total("comments") + total("messages")).toLocaleString()}</span>
          </div>
        </div>
      </div>

      <p className="muted">
        앱에 남은 기록으로 자동으로 센 숫자예요. 글자 수가 많다고 기여가 큰 건 아니니 참고용으로만 쓰세요. AI가 한 일은
        사람이 직접 한 일과 따로 셌어요.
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

      <h2 style={{ margin: "32px 0 14px", fontSize: 20 }}>멤버별 요약</h2>
      <div className="stack">
        {report.map((r) => (
          <section key={r.id} className="card">
            <div className="row" style={{ marginBottom: 10 }}>
              <Avatar name={r.name} />
              <h3 style={{ margin: 0 }}>{r.name}</h3>
            </div>
            <p>{summarySentence(r)}</p>
            {r.perDoc.length > 0 && (
              <ul className="list" style={{ marginBottom: 12 }}>
                {r.perDoc.map((d) => (
                  <li key={d.doc_id}>
                    <span className="icon">📝</span>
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

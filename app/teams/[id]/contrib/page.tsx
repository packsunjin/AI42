import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getTeamFor } from "@/lib/teams";
import { COLUMNS, summarySentence, teamReport } from "@/lib/contrib";
import PrintButton from "@/components/PrintButton";

export const dynamic = "force-dynamic";

export default async function ContribPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const team = getTeamFor(Number((await params).id), user.id);
  if (!team) notFound();
  const report = teamReport(team.id);
  const today = new Date().toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul" });

  return (
    <main>
      <p>
        <Link href={`/teams/${team.id}`}>← 팀으로</Link> | <PrintButton /> |{" "}
        <a href={`/api/teams/${team.id}/report`}>CSV(엑셀)로 받기</a>
      </p>
      <h1>{team.name} 기여도 보고서</h1>
      <p>
        {today} 기준. 앱에 남은 기록으로 자동으로 센 숫자예요. 글자 수가 많다고 기여가 큰 건 아니니 참고용으로만 쓰세요.
        AI가 한 일은 사람이 직접 한 일과 따로 셌어요.
      </p>

      <table border={1} cellPadding={4}>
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

      <h2>멤버별 요약</h2>
      {report.map((r) => (
        <section key={r.id}>
          <h3>{r.name}</h3>
          <p>{summarySentence(r)}</p>
          {r.perDoc.length > 0 && (
            <ul>
              {r.perDoc.map((d) => (
                <li key={d.doc_id}>
                  {d.title}: {d.ins}자 작성, {d.del}자 삭제{d.ai > 0 && `, AI 제안으로 ${d.ai}자`}
                </li>
              ))}
            </ul>
          )}
          <h4>날짜별 활동</h4>
          {r.timeline.length === 0 ? (
            <p>기록이 없어요.</p>
          ) : (
            <ul>
              {r.timeline.map((t) => (
                <li key={t.day}>
                  {t.day}: {t.items.join(" / ")}
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </main>
  );
}

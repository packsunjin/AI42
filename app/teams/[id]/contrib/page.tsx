import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { all } from "@/lib/db";
import { getTeamFor, listMembers } from "@/lib/teams";

export const dynamic = "force-dynamic";

type Row = { user_id: number; n: number };

/** user_id 별 숫자 하나씩 세는 쿼리를 Map 으로 */
function countBy(sql: string, teamId: number) {
  return new Map(all<Row>(sql, teamId).map((r) => [r.user_id, r.n]));
}

export default async function ContribPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const team = getTeamFor(Number((await params).id), user.id);
  if (!team) notFound();

  const members = listMembers(team.id);
  const messages = countBy("SELECT user_id, COUNT(*) n FROM messages WHERE team_id = ? AND via_ai = 0 GROUP BY user_id", team.id);
  const uploads = countBy(
    "SELECT user_id, COUNT(*) n FROM activity WHERE team_id = ? AND kind = 'file.upload' GROUP BY user_id",
    team.id,
  );
  const docsMade = countBy("SELECT creator_id user_id, COUNT(*) n FROM docs WHERE team_id = ? GROUP BY creator_id", team.id);
  const comments = countBy(
    `SELECT c.user_id, COUNT(*) n FROM comments c JOIN docs d ON d.id = c.doc_id
     WHERE d.team_id = ? AND c.via_ai = 0 GROUP BY c.user_id`,
    team.id,
  );
  // 직접 쓴 글자와, 내 AI의 제안이 수락돼서 들어간 글자를 따로 센다
  const edits = (col: string, viaAi: number) =>
    countBy(
      `SELECT e.user_id, SUM(e.${col}) n FROM doc_edits e JOIN docs d ON d.id = e.doc_id
       WHERE d.team_id = ? AND e.via_ai = ${viaAi} GROUP BY e.user_id`,
      team.id,
    );
  const inserted = edits("inserted", 0);
  const deleted = edits("deleted", 0);
  const aiInserted = edits("inserted", 1);
  const aiSuggestions = countBy(
    `SELECT s.user_id, COUNT(*) n FROM suggestions s JOIN docs d ON d.id = s.doc_id
     WHERE d.team_id = ? GROUP BY s.user_id`,
    team.id,
  );
  // 직접 활동한 날 수 (한국 시간 기준 날짜, AI가 한 일은 빼고)
  const days = countBy(
    `SELECT user_id, COUNT(DISTINCT day) n FROM (
       SELECT user_id, date(created_at, '+9 hours') day FROM messages WHERE team_id = ?1 AND via_ai = 0
       UNION SELECT user_id, date(created_at, '+9 hours') FROM activity WHERE team_id = ?1 AND kind NOT LIKE 'ai.%'
       UNION SELECT e.user_id, date(e.created_at, '+9 hours') FROM doc_edits e
             JOIN docs d ON d.id = e.doc_id WHERE d.team_id = ?1 AND e.via_ai = 0
     ) GROUP BY user_id`,
    team.id,
  );
  // 문서별로 누가 몇 글자를 썼는지
  const perDoc = all<{ user_id: number; doc_id: number; title: string; ins: number; del: number; ai: number }>(
    `SELECT e.user_id, d.id doc_id, d.title,
            SUM(CASE WHEN e.via_ai = 0 THEN e.inserted ELSE 0 END) ins,
            SUM(CASE WHEN e.via_ai = 0 THEN e.deleted ELSE 0 END) del,
            SUM(CASE WHEN e.via_ai = 1 THEN e.inserted ELSE 0 END) ai
     FROM doc_edits e JOIN docs d ON d.id = e.doc_id
     WHERE d.team_id = ? GROUP BY e.user_id, d.id ORDER BY ins DESC`,
    team.id,
  );

  const n = (m: Map<number, number>, id: number) => m.get(id) ?? 0;

  return (
    <main>
      <p><Link href={`/teams/${team.id}`}>← 팀으로</Link></p>
      <h1>{team.name} 기여도 요약</h1>
      <p>
        앱에 남은 기록으로 자동으로 센 숫자예요. 글자 수가 많다고 기여가 큰 건 아니니 참고용으로만 쓰세요.
        AI가 한 일은 사람이 직접 한 일과 따로 셌어요.
      </p>

      <table border={1} cellPadding={4}>
        <thead>
          <tr>
            <th>이름</th>
            <th>활동한 날</th>
            <th>만든 문서</th>
            <th>직접 쓴 글자</th>
            <th>지운 글자</th>
            <th>내 AI 제안</th>
            <th>AI 제안으로 들어간 글자</th>
            <th>댓글</th>
            <th>채팅</th>
            <th>올린 파일</th>
          </tr>
        </thead>
        <tbody>
          {members.map((m) => (
            <tr key={m.id}>
              <td>{m.name}</td>
              <td>{n(days, m.id)}일</td>
              <td>{n(docsMade, m.id)}</td>
              <td>{n(inserted, m.id)}</td>
              <td>{n(deleted, m.id)}</td>
              <td>{n(aiSuggestions, m.id)}</td>
              <td>{n(aiInserted, m.id)}</td>
              <td>{n(comments, m.id)}</td>
              <td>{n(messages, m.id)}</td>
              <td>{n(uploads, m.id)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>멤버별 요약 (복사해서 쓰기)</h2>
      {members.map((m) => {
        const mine = perDoc.filter((d) => d.user_id === m.id);
        return (
          <section key={m.id}>
            <h3>{m.name}</h3>
            <p>
              {n(days, m.id)}일 동안 활동. 문서 {n(docsMade, m.id)}개를 만들고 {n(inserted, m.id)}자를 직접 작성했으며, 댓글{" "}
              {n(comments, m.id)}개, 채팅 {n(messages, m.id)}개, 파일 {n(uploads, m.id)}개를 올림.
              {n(aiSuggestions, m.id) > 0 &&
                ` AI를 활용해 수정 제안 ${n(aiSuggestions, m.id)}개를 받았고, 그중 팀원이 수락한 ${n(aiInserted, m.id)}자가 문서에 반영됨.`}
            </p>
            {mine.length > 0 && (
              <ul>
                {mine.map((d) => (
                  <li key={d.doc_id}>
                    {d.title}: {d.ins}자 작성, {d.del}자 삭제{d.ai > 0 && `, AI 제안으로 ${d.ai}자`}
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </main>
  );
}

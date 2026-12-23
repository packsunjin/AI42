import "server-only";
import { all } from "./db";
import { listMembers } from "./teams";
import { inClassBy } from "./classes";
import { doneBy } from "./tasks";

/*
 * 기여도 계산. 선생님은 빼고, AI가 한 일은 사람이 직접 한 일과 따로 센다.
 * 날짜는 한국 시간 기준.
 */

const DAY = "date(created_at, '+9 hours')";

type Row = { user_id: number; n: number };

export type MemberReport = {
  id: number;
  name: string;
  days: number; // 직접 활동한 날 수
  docsMade: number;
  inserted: number; // 직접 쓴 글자
  inClass: number; // 그중 수업 시간에 쓴 글자 (수업 모드)
  tasksDone: number; // 맡아서 끝낸 할 일
  deleted: number;
  aiSuggestions: number; // 내 AI가 낸 제안 수
  aiInserted: number; // 내 AI 제안이 수락돼 들어간 글자
  comments: number;
  messages: number;
  uploads: number;
  perDoc: { doc_id: number; title: string; ins: number; del: number; ai: number }[];
  timeline: { day: string; items: string[] }[]; // 날짜별로 한 일
};

export function teamReport(teamId: number): MemberReport[] {
  const countBy = (sql: string) => new Map(all<Row>(sql, teamId).map((r) => [r.user_id, r.n]));
  const n = (m: Map<number, number>, id: number) => m.get(id) ?? 0;
  const docsJoin = "JOIN docs d ON d.id = e.doc_id WHERE d.team_id = ?";

  const messages = countBy("SELECT user_id, COUNT(*) n FROM messages WHERE team_id = ? AND via_ai = 0 GROUP BY user_id");
  const uploads = countBy("SELECT user_id, COUNT(*) n FROM activity WHERE team_id = ? AND kind = 'file.upload' GROUP BY user_id");
  const docsMade = countBy("SELECT creator_id user_id, COUNT(*) n FROM docs WHERE team_id = ? GROUP BY creator_id");
  const comments = countBy(
    "SELECT e.user_id, COUNT(*) n FROM comments e " + docsJoin + " AND e.via_ai = 0 GROUP BY e.user_id",
  );
  const edits = (col: string, viaAi: number) =>
    countBy(`SELECT e.user_id, SUM(e.${col}) n FROM doc_edits e ${docsJoin} AND e.via_ai = ${viaAi} GROUP BY e.user_id`);
  const inserted = edits("inserted", 0);
  const inClass = inClassBy(teamId);
  const tasksDone = doneBy(teamId);
  const deleted = edits("deleted", 0);
  const aiInserted = edits("inserted", 1);
  const aiSuggestions = countBy("SELECT e.user_id, COUNT(*) n FROM suggestions e " + docsJoin + " GROUP BY e.user_id");
  const days = countBy(
    `SELECT user_id, COUNT(DISTINCT day) n FROM (
       SELECT user_id, ${DAY} day FROM messages WHERE team_id = ?1 AND via_ai = 0
       UNION SELECT user_id, ${DAY} FROM activity WHERE team_id = ?1 AND kind NOT LIKE 'ai.%'
       UNION SELECT e.user_id, date(e.created_at, '+9 hours') FROM doc_edits e
             JOIN docs d ON d.id = e.doc_id WHERE d.team_id = ?1 AND e.via_ai = 0
     ) GROUP BY user_id`,
  );
  const perDoc = all<{ user_id: number; doc_id: number; title: string; ins: number; del: number; ai: number }>(
    `SELECT e.user_id, d.id doc_id, d.title,
            SUM(CASE WHEN e.via_ai = 0 THEN e.inserted ELSE 0 END) ins,
            SUM(CASE WHEN e.via_ai = 0 THEN e.deleted ELSE 0 END) del,
            SUM(CASE WHEN e.via_ai = 1 THEN e.inserted ELSE 0 END) ai
     FROM doc_edits e ${docsJoin} GROUP BY e.user_id, d.id ORDER BY ins DESC`,
    teamId,
  );

  // 날짜별로 한 일: (사람 id, 날짜, 문장) 줄들을 모은다
  const lines = all<{ user_id: number; day: string; text: string }>(
    `SELECT e.user_id, date(e.created_at, '+9 hours') day,
            CASE WHEN e.via_ai = 1
                 THEN '(AI) 내 AI의 제안이 수락되어 문서 "' || d.title || '"에 ' || SUM(e.inserted) || '자 반영'
                 ELSE '문서 "' || d.title || '"에 ' || SUM(e.inserted) || '자 작성, ' || SUM(e.deleted) || '자 삭제'
            END text
     FROM doc_edits e JOIN docs d ON d.id = e.doc_id WHERE d.team_id = ?1
     GROUP BY e.user_id, day, d.id, e.via_ai
     UNION ALL
     SELECT a.user_id, date(a.created_at, '+9 hours') day, '문서 "' || d.title || '"에서 질문 ' || COUNT(*) || '개에 답해 글을 채움'
     FROM doc_answers a JOIN docs d ON d.id = a.doc_id WHERE d.team_id = ?1 GROUP BY a.user_id, day, d.id
     UNION ALL
     SELECT user_id, ${DAY}, '채팅 ' || COUNT(*) || '개' FROM messages
     WHERE team_id = ?1 AND via_ai = 0 GROUP BY user_id, ${DAY}
     UNION ALL
     SELECT user_id, ${DAY},
            CASE kind WHEN 'team.create' THEN '팀 "' || detail || '" 만듦'
                      WHEN 'team.join' THEN '팀에 참여'
                      WHEN 'file.upload' THEN '파일 "' || detail || '" 올림'
                      WHEN 'doc.create' THEN '문서 "' || detail || '" 만듦'
                      WHEN 'deck.make' THEN '"' || detail || '" 발표 만듦'
                      WHEN 'task.done' THEN '할 일 "' || detail || '" 끝냄'
                      WHEN 'comment' THEN '문서 "' || detail || '"에 댓글'
                      WHEN 'ai.suggest' THEN '(AI) 내 AI가 문서 "' || detail || '"에 수정 제안'
                      WHEN 'ai.comment' THEN '(AI) 내 AI가 문서 "' || detail || '"에 댓글'
            END
     FROM activity WHERE team_id = ?1 AND kind NOT IN ('file.delete')
     ORDER BY day`,
    teamId,
  );

  return listMembers(teamId)
    .filter((m) => m.role !== "teacher")
    .map((m) => {
      const byDay = new Map<string, string[]>();
      for (const l of lines) {
        if (l.user_id !== m.id || !l.text) continue;
        byDay.set(l.day, [...(byDay.get(l.day) ?? []), l.text]);
      }
      return {
        id: m.id,
        name: m.name,
        days: n(days, m.id),
        docsMade: n(docsMade, m.id),
        inserted: n(inserted, m.id),
        inClass: n(inClass, m.id),
        tasksDone: n(tasksDone, m.id),
        deleted: n(deleted, m.id),
        aiSuggestions: n(aiSuggestions, m.id),
        aiInserted: n(aiInserted, m.id),
        comments: n(comments, m.id),
        messages: n(messages, m.id),
        uploads: n(uploads, m.id),
        perDoc: perDoc.filter((d) => d.user_id === m.id),
        timeline: [...byDay].map(([day, items]) => ({ day, items })),
      };
    });
}

/** 생기부에 옮겨 쓰기 좋은 한 문단 요약 */
export function summarySentence(r: MemberReport): string {
  let s =
    `${r.days}일 동안 활동. 문서 ${r.docsMade}개를 만들고 ${r.inserted}자를 직접 작성했으며, ` +
    `댓글 ${r.comments}개, 채팅 ${r.messages}개, 파일 ${r.uploads}개를 올림.`;
  if (r.tasksDone > 0) s += ` 맡은 할 일 ${r.tasksDone}개를 끝냄.`;
  if (r.inClass > 0) s += ` 직접 쓴 글자 중 ${r.inClass}자는 수업 시간에 작성함.`;
  if (r.aiSuggestions > 0)
    s += ` AI를 활용해 수정 제안 ${r.aiSuggestions}개를 받았고, 그중 팀원이 수락한 ${r.aiInserted}자가 문서에 반영됨.`;
  return s;
}

/** 표의 칸 (화면 표와 CSV가 같이 쓴다) */
export const COLUMNS: [string, (r: MemberReport) => string | number][] = [
  ["이름", (r) => r.name],
  ["활동한 날", (r) => r.days],
  ["만든 문서", (r) => r.docsMade],
  ["직접 쓴 글자", (r) => r.inserted],
  ["그중 수업 중", (r) => r.inClass],
  ["지운 글자", (r) => r.deleted],
  ["내 AI 제안", (r) => r.aiSuggestions],
  ["AI 제안으로 들어간 글자", (r) => r.aiInserted],
  ["댓글", (r) => r.comments],
  ["채팅", (r) => r.messages],
  ["올린 파일", (r) => r.uploads],
  ["끝낸 할 일", (r) => r.tasksDone],
];

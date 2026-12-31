import "server-only";
import { answersOf } from "./aiLog";
import { secondsOf } from "./brief";
import { inClassBy } from "./classes";
import { all } from "./db";
import { deckOfDoc } from "./deckStore";
import { authorship, docMarks, listDocs } from "./docs";
import { sharesOf, writersOf, type Share } from "./docView";
import { fillFrame } from "./josa";
import { doneTasks, type DoneTask } from "./tasks";
import { listMembers } from "./teams";

/*
 * 기여도. 글자 수보다 무엇을 했는지(한 일)를 먼저 보여 준다: 쓴 칸, 적은 재료, 모은 자료, 의견, 맡아서 한 일, 발표, 말로 설명.
 * 선생님은 빼고, AI가 한 일은 사람이 직접 한 일과 따로 센다. 날짜는 한국 시간 기준.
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
  deleted: number;
  aiSuggestions: number; // 내 AI가 낸 제안 수
  aiInserted: number; // 내 AI 제안이 수락돼 들어간 글자
  comments: number;
  messages: number;
  uploads: number;
  wrote: Place[]; // 주로 쓴 칸
  fixed: Place[]; // AI가 쓴 글이나 가져온 글을 고친 칸
  facts: string[]; // 질문에 답해서 글에 넣은 문장
  checked: number; // AI가 보탠 것을 확인한 수
  files: string[]; // 올린 자료 이름
  did: DoneTask[]; // 끝낸 할 일, 앱 밖에서 한 일
  slides: number; // 맡은 발표 장
  seconds: number; // 맡은 발표 시간
  drills: number; // 말로 답할 수 있는 질문
  timeline: { day: string; items: string[] }[]; // 날짜별로 한 일
};

/** 문서 하나에서 맡은 칸들 */
export type Place = { doc: string; parts: string[] };
/** 문서마다 칸별로 누가 썼는지 */
export type DocShares = { id: number; title: string; parts: Share[] };

export const docShares = (teamId: number): DocShares[] =>
  listDocs(teamId)
    .map((d) => ({ id: d.id, title: d.title, parts: sharesOf(authorship(d.id)).filter((s) => s.all) }))
    .filter((d) => d.parts.length);

/** 칸 이름에서 설명은 뺀다: "변인 (바꾼 것, 같게 둔 것, 잰 것)" → "변인" */
export const partName = (s: Share) => s.title.replace(/\s*[([].*$/, "").replace(/^\(?\d{1,2}[.)](?!\d)\s*/, "").replace(/[:：]$/, "") || s.title || "본문";

export function teamReport(teamId: number, shares = docShares(teamId)): MemberReport[] {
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
  const did = doneTasks(teamId);
  const drills = countBy("SELECT e.user_id, COUNT(*) n FROM drills e " + docsJoin + " AND d.deleted_at IS NULL AND e.ok = 1 GROUP BY e.user_id");
  const files = all<{ uploader_id: number; name: string }>("SELECT uploader_id, name FROM files WHERE team_id = ? ORDER BY id", teamId);
  const docs = shares.map((d) => ({ ...d, writers: d.parts.map(writersOf) }));
  const live = listDocs(teamId).map((d) => ({ facts: answersOf(d.id), marks: [...docMarks(d.id).who], slides: deckOfDoc(d.id)?.slides ?? [] }));
  /** 이 사람이 쓴 칸. fixed: 고치기만 한 칸 */
  const places = (id: number, fixed: boolean): Place[] =>
    docs
      .map((d) => ({ doc: d.title, parts: d.parts.filter((_, i) => d.writers[i].fixed === fixed && d.writers[i].ids.includes(id)).map(partName) }))
      .filter((p) => p.parts.length);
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

  // 날짜별로 한 일: (사람 id, 날짜, 문장) 줄들을 모은다
  const lines = all<{ user_id: number; day: string; text: string }>(
    `SELECT e.user_id, date(e.created_at, '+9 hours') day,
            CASE WHEN e.via_ai = 1
                 THEN '(AI) AI가 쓴 글 ' || SUM(e.inserted) || '자가 문서 "' || d.title || '"에 들어감'
                 ELSE '문서 "' || d.title || '"에 ' || SUM(e.inserted) || '자 작성, ' || SUM(e.deleted) || '자 삭제'
            END text
     FROM doc_edits e JOIN docs d ON d.id = e.doc_id WHERE d.team_id = ?1
     GROUP BY e.user_id, day, d.id, e.via_ai HAVING SUM(e.inserted) != 0 OR SUM(e.deleted) != 0
     UNION ALL
     SELECT a.user_id, date(a.created_at, '+9 hours') day, '문서 "' || d.title || '"에서 질문 ' || COUNT(*) || '개에 답해 글을 채움'
     FROM doc_answers a JOIN docs d ON d.id = a.doc_id WHERE d.team_id = ?1 GROUP BY a.user_id, day, d.id
     UNION ALL
     SELECT e.user_id, date(e.at, '+9 hours') day, '문서 "' || d.title || '" 질문 연습에서 ' || COUNT(*) || '개에 말로 답함'
     FROM drills e JOIN docs d ON d.id = e.doc_id WHERE d.team_id = ?1 AND e.ok = 1 GROUP BY e.user_id, day, d.id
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
                      WHEN 'task.did' THEN '앱 밖에서 한 일을 적음: ' || detail
                      WHEN 'doc.draft' THEN '(AI) 문서 "' || detail || '"에 다른 AI가 써 준 글을 넣음'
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
        deleted: n(deleted, m.id),
        aiSuggestions: n(aiSuggestions, m.id),
        aiInserted: n(aiInserted, m.id),
        comments: n(comments, m.id),
        messages: n(messages, m.id),
        uploads: n(uploads, m.id),
        wrote: places(m.id, false),
        fixed: places(m.id, true),
        facts: live.flatMap((d) => d.facts.filter((a) => a.user_id === m.id).map((a) => a.text)),
        checked: live.flatMap((d) => d.marks).filter(([key, by]) => key.startsWith("new:") && by === m.id).length,
        files: files.filter((f) => f.uploader_id === m.id).map((f) => f.name),
        did: did.filter((t) => t.user_id === m.id),
        slides: live.flatMap((d) => d.slides).filter((s) => s.who === m.name).length,
        seconds: live.flatMap((d) => d.slides).reduce((sum, s) => sum + (s.who === m.name ? secondsOf(s.script) : 0), 0),
        drills: n(drills, m.id),
        timeline: [...byDay].map(([day, items]) => ({ day, items })),
      };
    });
}

const partCount = (r: MemberReport) => [...r.wrote, ...r.fixed].reduce((n, p) => n + p.parts.length, 0);
const minutes = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}분${s % 60 ? ` ${s % 60}초` : ""}` : `${s}초`);
const placeText = (ps: Place[]) => ps.map((p) => `"${p.doc}"의 ${p.parts.join(", ")}`).join(" / ");
const few = (xs: string[], n = 6) => xs.slice(0, n).join(", ") + (xs.length > n ? ` 밖에 ${xs.length - n}개` : "");

/** 한 일. n: 별 크기를 정할 수, say: 얼마나, more: 무엇인지 (화면 표, 사람마다 요약, CSV가 같이 쓴다) */
export const DEEDS: { name: string; n: (r: MemberReport) => number; say: (r: MemberReport) => string; more: (r: MemberReport) => string }[] = [
  {
    name: "쓴 칸", n: partCount, say: (r) => `${partCount(r)}칸`,
    more: (r) => [placeText(r.wrote), r.fixed.length ? `AI가 쓴 글이나 가져온 글을 고침: ${placeText(r.fixed)}` : ""].filter(Boolean).join(". "),
  },
  {
    name: "적은 재료", n: (r) => r.facts.length + r.checked, say: (r) => `${r.facts.length + r.checked}개`,
    more: (r) => [...r.facts.slice(0, 5), r.facts.length > 5 ? `밖에 ${r.facts.length - 5}개` : "", r.checked ? `AI가 보탠 것 ${r.checked}개를 확인함` : ""].filter(Boolean).join(" / "),
  },
  { name: "모은 자료", n: (r) => r.uploads, say: (r) => `${r.uploads}개`, more: (r) => few(r.files) },
  { name: "의견", n: (r) => r.comments, say: (r) => `댓글 ${r.comments}개`, more: () => "" },
  { name: "맡은 일", n: (r) => r.did.length, say: (r) => `${r.did.length}개`, more: (r) => few(r.did.map((t) => t.title + (t.seen ? `(${t.seen} 확인)` : ""))) },
  { name: "발표", n: (r) => r.seconds, say: (r) => minutes(r.seconds), more: (r) => `${r.slides}장` },
  { name: "말로 설명", n: (r) => r.drills, say: (r) => `질문 ${r.drills}개`, more: () => "" },
];

/** 생기부에 옮겨 쓰기 좋은 한 문단 요약. 한 일부터, 글자 수는 끝에 */
export function summarySentence(r: MemberReport): string {
  const s = [
    r.wrote.length && `${placeText(r.wrote)} 칸을 씀.`,
    r.fixed.length && `${placeText(r.fixed)} 칸은 AI가 쓴 글이나 가져온 글을 고쳐 씀.`,
    r.facts.length && `질문에 답해 직접 겪은 것 ${r.facts.length}개를 글에 넣음.`,
    r.checked && `AI가 보탠 내용 ${r.checked}개가 맞는지 확인함.`,
    r.uploads && `자료 ${r.uploads}개를 올림.`,
    r.did.length && `${fillFrame("{}을/를", few(r.did.map((t) => t.title)))} 맡아서 끝냄.`,
    r.comments && `댓글 ${r.comments}개로 의견을 냄.`,
    r.slides && `발표 ${r.slides}장(${minutes(r.seconds)})을 맡음.`,
    r.drills && `글에 대한 예상 질문 ${r.drills}개에 말로 답할 수 있음.`,
    `${r.days === 1 ? "하루" : `${r.days}일`} 동안 활동했고 직접 쓴 글자는 ${r.inserted.toLocaleString()}자${r.inClass ? `(수업 시간에 ${r.inClass.toLocaleString()}자)` : ""}.`,
    r.aiInserted && `AI가 쓴 글자는 ${r.aiInserted.toLocaleString()}자.`,
  ];
  return s.filter(Boolean).join(" ");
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
  ["AI가 쓴 글자", (r) => r.aiInserted],
  ["댓글", (r) => r.comments],
  ["채팅", (r) => r.messages],
  ["올린 파일", (r) => r.uploads],
  ["끝낸 할 일", (r) => r.did.length],
];

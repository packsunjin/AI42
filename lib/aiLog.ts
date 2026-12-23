import "server-only";
import { all, db, get } from "./db";
import { partsOf } from "./added";
import { docMarks, docText, draftsOf, getDoc } from "./docs";
import { findGaps } from "./gaps";
import type { Job } from "./request";

/**
 * 문서의 AI 활용 내역.
 * 2025.12 교육부 '수행평가 시 AI 활용 관리 방안'은 AI를 쓴 과정(어떤 AI, 무엇을 물었는지, 어디에 썼는지)을
 * 밝히도록 지도하라고 한다. 표기 양식은 정해지지 않았으니 선생님 안내가 있으면 그것을 따른다.
 */
export type AiUse = {
  day: string;
  name: string;
  via: string;
  request: string;
  total: number;
  accepted: number;
  rejected: number;
  items: { find: string; replace: string; reason: string; status: string }[];
};

/** ai: 0 직접, 1 답을 AI가 문장으로 이음, 2 글자리 AI가 답의 띄어쓰기·말끝을 다듬음 (이 기기에서) */
export function saveAnswer(docId: number, userId: number, question: string, text: string, ai: 0 | 1 | 2) {
  db.prepare("INSERT INTO doc_answers (doc_id, user_id, question, text, ai) VALUES (?, ?, ?, ?, ?)").run(
    docId, userId, question.slice(0, 300), text.slice(0, 2000), ai,
  );
}

export type Answer = { user_id: number; name: string; question: string; text: string; ai: number; day: string };
export const ANSWER_AI = ["", "답을 AI가 문장으로 이음", "글자리 AI가 답을 다듬음"];

/** 질문에 답해서 채운 문장 중 지금 글에 남아 있는 것 (되돌리거나 지운 것은 빠진다) */
export function answersOf(docId: number): Answer[] {
  const now = docText(docId);
  const seen = new Set<string>();
  return all<Answer>(
    `SELECT a.user_id, u.name, a.question, a.text, a.ai, date(a.created_at, '+9 hours') AS day
     FROM doc_answers a JOIN users u ON u.id = a.user_id WHERE a.doc_id = ? ORDER BY a.id`,
    docId,
  ).filter((a) => now.includes(a.text) && !seen.has(a.text) && seen.add(a.text));
}

export function aiLog(docId: number) {
  const rows = all<{
    name: string;
    via: string;
    request: string;
    find: string;
    replace: string;
    reason: string;
    status: string;
    day: string;
    minute: string;
  }>(
    `SELECT u.name, s.via, s.request, s.find, s.replace, s.reason, s.status,
            date(s.created_at, '+9 hours') AS day, strftime('%Y-%m-%d %H:%M', s.created_at) AS minute
     FROM suggestions s JOIN users u ON u.id = s.user_id WHERE s.doc_id = ? ORDER BY s.id`,
    docId,
  );
  // 같은 사람이 같은 부탁으로 한 번에 받은 제안끼리 묶는다
  const uses: AiUse[] = [];
  const key = new Map<string, AiUse>();
  for (const r of rows) {
    const k = [r.name, r.via, r.request, r.request ? "" : r.minute].join("|");
    let u = key.get(k);
    if (!u) {
      u = { day: r.day, name: r.name, via: r.via || "AI", request: r.request, total: 0, accepted: 0, rejected: 0, items: [] };
      key.set(k, u);
      uses.push(u);
    }
    u.total++;
    if (r.status === "accepted") u.accepted++;
    if (r.status === "rejected") u.rejected++;
    u.items.push({ find: r.find, replace: r.replace, reason: r.reason, status: r.status });
  }
  const chars = get<{ own: number; ai: number }>(
    `SELECT COALESCE(SUM(CASE WHEN via_ai = 0 THEN inserted END), 0) AS own,
            COALESCE(SUM(CASE WHEN via_ai = 1 THEN inserted END), 0) AS ai
     FROM doc_edits WHERE doc_id = ?`,
    docId,
  ) ?? { own: 0, ai: 0 };
  return { uses, chars, answers: answersOf(docId), drafts: draftsOf(docId), check: checked(docId) };
}

/** AI 글에만 있던 내용(lib/added.ts)을 얼마나 확인했는지. out: 고치거나 뺀 것, left: 아직 안 본 것 */
function checked(docId: number) {
  const { added, kept } = docMarks(docId);
  const text = docText(docId);
  const left = findGaps(text, getDoc(docId)?.kind ?? "free", kept, [], added).filter((g) => g.sure).flatMap((g) => g.id.split("｜")).length;
  return { all: added.length, out: added.filter((a) => !text.includes(partsOf(a)[1])).length, left };
}

export const JOB_SAID: Record<Job | "", string> = {
  draft: "모둠이 적은 재료로 초안을 써 달라고 부탁함",
  polish: "내용은 두고 말만 다듬어 달라고 부탁함",
  fit: "내용은 두고 길이를 맞춰 달라고 부탁함",
  "": "AI가 쓴 글을 가져옴",
};
/** 넣은 글이 어디에 얼마나 들어갔는지: "7칸에 1,234자" */
export const placed = (d: { places: string; chars: number }) => {
  const n = JSON.parse(d.places).length;
  return `${n ? `${n}칸에 ` : ""}${d.chars.toLocaleString()}자`;
};

/** 보고서에 적을 줄들. uses: AI를 쓴 기록 (없으면 빈 배열), own: 직접 채운 곳 */
export function aiLines(log: ReturnType<typeof aiLog>): { uses: string[]; own: string[] } {
  const { uses, chars, answers, drafts, check } = log;
  const who = new Map<string, number>();
  for (const a of answers) who.set(a.name, (who.get(a.name) ?? 0) + 1);
  const tidied = answers.filter((a) => a.ai === 2).length;
  const own = answers.length
    ? [
        `직접 채운 곳: 글자리의 빈 곳 찾기가 물은 질문에 모둠원이 답해서 ${answers.length}곳을 채웠습니다 (${[...who].map(([n, k]) => `${n} ${k}곳`).join(", ")}).` +
          (tidied ? ` 그중 ${tidied}곳은 글자리 AI가 답의 띄어쓰기·조사·말끝·줄임말만 다듬었습니다.` : ""),
      ]
    : [];
  if (!uses.length && !drafts.length) return { uses: [], own };
  const kinds = [...new Set([...drafts, ...uses].map((u) => u.via))].join(", ");
  const pct = chars.own + chars.ai ? Math.round((chars.ai / (chars.own + chars.ai)) * 100) : 0;
  const lines = uses.map((u) => {
    const what = u.request ? `"${u.request}"라고 부탁함` : "수정 제안을 받음";
    return `- ${u.day.replaceAll("-", ".")} ${u.name}: ${what}. 제안 ${u.total}개 중 ${u.accepted}개 수락, ${u.rejected}개 거절.`;
  });
  const got = drafts.map((d) => `- ${d.day.replaceAll("-", ".")} ${d.name}: ${d.via}, ${JOB_SAID[d.job as Job | ""]}. ${placed(d)}를 넣음.${d.request ? ` 더 적은 말: "${d.request.replace(/\s+/g, " ")}"` : ""}`);
  const how = !drafts.length
    ? "AI는 문서를 직접 고치지 않고 수정 제안만 했으며, 모둠원이 읽고 수락한 것만 반영했습니다."
    : `AI에게 받은 글을 넣은 뒤 모둠원이 읽고 고쳤습니다.${uses.length ? " AI의 수정 제안은 읽고 수락한 것만 반영했습니다." : ""}`;
  const looked = check.all
    ? [`확인한 것: AI가 보탠 내용 ${check.all}개 가운데 ${check.all - check.left}개를 확인해서 ${check.out}개는 고치거나 뺐습니다.`]
    : [];
  return {
    uses: [
      `사용한 AI: ${kinds}`,
      `사용 방법: ${how}`,
      ...got,
      ...lines,
      ...looked,
      `반영된 글자: 직접 쓴 글자 ${chars.own.toLocaleString()}자, ${drafts.length ? "AI가 쓴 글자" : "AI 제안으로 들어간 글자"} ${chars.ai.toLocaleString()}자 (${pct}%).`,
    ],
    own,
  };
}

/** 보고서 끝에 붙일 글 */
export function aiLogText(title: string, log: ReturnType<typeof aiLog>) {
  const { uses, own } = aiLines(log);
  // 다른 곳에서 AI로 쓴 글을 붙였는지는 알 수 없으니, 안 썼다고 단정하지 않는다
  const none = [`글자리 안에서 이 문서("${title}")에 AI를 쓴 기록은 없습니다.`, "다른 AI로 쓴 초안: (있으면 어떤 AI에게 무엇을 부탁했는지, 없으면 '없음')"];
  return ["AI 활용 내역", ...(uses.length ? uses : none), ...own].join("\n");
}

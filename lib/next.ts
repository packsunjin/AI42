import "server-only";
import { all, get } from "./db";
import { authorship, docMarks, docText, listDocs } from "./docs";
import { deckOfDoc, NO_DECK } from "./deckStore";
import { filledOf, sections } from "./docView";
import { findGaps, wordsOf } from "./gaps";
import { isBlank } from "./request";
import { parseRubric, rubricNeeds } from "./rubric";
import { daysTo, doneTasks } from "./tasks";

/*
 * 지금 할 것. 문서마다 어디까지 됐는지 보고, 다음에 할 일을 하나만 고른다.
 * 선생님 피드백 → AI 제안 → AI가 보탠 것 확인 → 빈 곳 답하기 → 다 됐으면 완성본, 발표, 질문 연습.
 */

/** n/of: 채운 칸, asks: 답할 빈 곳, news: 그중 AI가 보탠 것, writers: 빈 곳마다 그 문장을 쓴 사람 */
export type Progress = { n: number; of: number; blank: boolean; gaps: number; asks: number; news: number; minutes: number; writers: (number | null)[] };

const SECONDS = [10, 40, 120, 90]; // 빈 곳 종류(lib/gaps.ts 의 GROUPS)마다 어림잡은 시간
const cache = new Map<number, { key: string; is: Progress }>(); // 글이 안 바뀌었으면 다시 안 찾는다

export function progressOf(doc: { id: number; kind: string; rubric?: string }): Progress {
  const text = docText(doc.id);
  const { added, kept } = docMarks(doc.id);
  const key = [doc.kind, text, added, [...kept], doc.rubric].join("\n");
  const old = cache.get(doc.id);
  if (old?.key === key) return old.is;
  const rub = doc.rubric ? parseRubric(doc.rubric) : null;
  const gaps = findGaps(text, doc.kind, kept, [], added, rub ? rubricNeeds(rub, text) : []);
  const asks = gaps.filter((g) => g.make || g.cuts);
  let end = 0;
  const runs = asks.length ? authorship(doc.id).map((r) => ({ userId: r.userId, end: (end += r.text.length) })) : [];
  const is = {
    ...filledOf(sections(text)),
    blank: isBlank(text),
    gaps: gaps.length,
    asks: asks.length,
    news: asks.filter((g) => g.id.startsWith("new:")).flatMap((g) => wordsOf(g.id)).length,
    minutes: Math.ceil(asks.reduce((s, g) => s + (g.sure ? 10 : SECONDS[g.group]), 0) / 60),
    writers: asks.map((g) => (g.quote ? (runs.find((r) => r.end > g.start + g.quote.length / 2)?.userId ?? null) : null)),
  };
  if (cache.size > 500) cache.clear();
  cache.set(doc.id, { key, is });
  return is;
}

/** 모둠의 글이 어디까지 됐나: 최근 문서들의 채운 칸과 가장 가까운 내는 날 */
export function teamProgress(teamId: number) {
  const docs = listDocs(teamId).slice(0, 5);
  const ps = docs.map(progressOf);
  return {
    n: ps.reduce((s, p) => s + p.n, 0),
    of: ps.reduce((s, p) => s + p.of, 0),
    gaps: ps.reduce((s, p) => s + p.gaps, 0),
    due: docs.flatMap((d) => (d.due && daysTo(d.due) >= -3 ? [d.due] : [])).sort()[0] ?? null,
  };
}

export type Todo = {
  id: string;
  head: string; // 할 일
  from: string; // 문서나 모둠 이름
  say: string;
  go: string; // 단추 글
  href: string;
  more: [string, string][]; // 같이 할 수 있는 것 [글, 주소]
  due: string | null;
  docId?: number;
  part?: { n: number; of: number }; // 별자리로 보여 줄 진행
  invite?: string; // 단추를 누르면 바로 보낼 초대 코드
  order: number; // 작을수록 급하다
};

const OLD = 21; // 이만큼(일) 안 고친 문서와 내는 날이 사흘 넘게 지난 문서는 끝난 것으로 본다

/** 이 모둠에서 내가 지금 할 것, 급한 순서로 */
export function todosOf(teamId: number, me: number, limit = 12): Todo[] {
  const out: Todo[] = [];
  const docs = listDocs(teamId);
  const { name: team, invite_code } = get<{ name: string; invite_code: string }>("SELECT name, invite_code FROM teams WHERE id = ?", teamId)!;
  const crew = get<{ n: number }>("SELECT COUNT(*) n FROM team_members WHERE team_id = ? AND role != 'teacher'", teamId)!.n;
  for (const d of docs.slice(0, limit)) {
    const left = d.due ? daysTo(d.due) : null;
    if (left !== null ? left < -3 : daysTo(d.updated_at.slice(0, 10)) < -OLD) continue;
    const p = progressOf(d);
    const url = `/docs/${d.id}`;
    const feedback = all(
      `SELECT 1 FROM comments c JOIN team_members m ON m.team_id = ? AND m.user_id = c.user_id AND m.role = 'teacher' WHERE c.doc_id = ? AND c.resolved = 0`, teamId, d.id,
    ).length;
    const offers = all("SELECT 1 FROM suggestions WHERE doc_id = ? AND status = 'pending'", d.id).length;
    const mine = p.writers.filter((w) => w === me).length;
    const about = `약\u00a0${p.minutes}분이면 돼요.${mine && crew > 1 ? ` ${mine}개는 내가 쓴 곳이에요.` : ""}${left !== null && left <= 1 ? " 쉬운 것부터 나와요." : ""}`;
    const [rank, head, say, go, to] = (
      feedback ? [0, `선생님 피드백 ${feedback}개 보기`, "고친 다음 해결로 바꾸면 여기서 사라져요.", "피드백 보기", "#comments"]
      : offers ? [1, `AI 제안 ${offers}개 정하기`, "받아들여야 글에 들어가요.", "제안 보기", "#suggestions"]
      : p.blank ? [4, "글 시작하기", "질문에 답하거나, AI가 써 준 글을 넣으면 돼요.", "시작하기", ""]
      : p.news ? [2, `AI가 보탠 것 ${p.news}개 확인하기`, "우리가 적은 적 없는 말이에요. 맞는지만 눌러 주면 돼요.", "확인하기", "#ask"]
      : p.asks ? [3, `빈 곳 ${p.asks}개에 답하기`, about, "답하기", "#ask"]
      : p.gaps ? [3, `글자 수 맞추기`, `정해진 글자 수와 안 맞는 칸이 ${p.gaps}개 있어요.`, "맞추기", "#gaps"]
      : [9, "완성본 받기", "빈 곳이 없어요. 파일로 받아서 내면 돼요.", "완성본 보기", "/paper"]
    ) as [number, string, string, string, string];
    const talk: [string, string][] = NO_DECK.includes(d.kind) ? [] : [[deckOfDoc(d.id) ? "발표" : "발표 만들기", `${url}/slides`]];
    out.push({
      id: `doc:${d.id}`, head, from: d.title, say, go, href: url + to, due: d.due, docId: d.id,
      more: rank === 9 ? [...talk, ["질문 연습", `${url}/practice`]] : [],
      part: p.of ? { n: p.n, of: p.of } : undefined,
      order: (rank === 9 ? 10_000 : 0) + Math.max(left ?? 60, 0) * 10 + rank,
    });
  }
  const did = doneTasks(teamId).filter((t) => !t.seen && t.user_id !== me);
  if (did.length)
    out.push({ id: `did:${teamId}`, head: `친구가 한 일 ${did.length}개 확인하기`, from: team, say: "맞으면 맞아요를 눌러 주세요.", go: "확인하기", href: `/teams/${teamId}/contrib#did`, more: [], due: null, order: 605 });
  if (docs.length && crew < 2)
    out.push({ id: `invite:${teamId}`, head: "친구 초대하기", from: team, say: "아직 혼자예요. 링크를 단톡방에 보내면 눌러서 바로 들어와요.", go: "초대하기", href: `/teams/${teamId}#members`, more: [], invite: invite_code, due: null, order: 606 });
  return out.sort((a, b) => a.order - b.order);
}

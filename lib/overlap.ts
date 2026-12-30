import "server-only";
import { all } from "./db";
import { peekText } from "./docs";
import { anglesFor, isSimilar, shared, topicWords, type Angle } from "./overlapWords";

/*
 * 주제 겹침. 같은 수업(반)에 연결된 다른 모둠의 보고서 가운데 제목과 탐구 질문이 비슷한 것을 찾는다.
 * 학생에게는 다른 모둠의 주제 제목만 보인다 (모둠 이름, 사람 이름은 안 보이고 제목 속 이름도 가린다).
 */

/** 탐구 질문이 들어가는 칸의 이름 (lib/templates.ts) */
const ASK_HEAD = /^(탐구 주제|탐구 질문.*|실험 제목|가설|주제)\s*$/;

/** 글에서 탐구 질문 칸 밑의 줄 (빈 줄까지, 세 줄까지) */
export function questionIn(text: string): string {
  const lines = text.split("\n");
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (!ASK_HEAD.test(lines[i].trim())) continue;
    for (let k = i + 1; k < lines.length && k <= i + 3; k++) {
      const l = lines[k].trim();
      if (!l) break;
      out.push(l);
    }
  }
  return out.join(" ").slice(0, 300);
}

type Row = { id: number; team_id: number; team: string; title: string; updated_at: string };
type Topic = Row & { words: Set<string>; text: string };

// 글을 읽는 것은 무거워서 문서마다 마지막으로 고친 때까지 기억해 둔다
const g = globalThis as unknown as { __overlap?: Map<number, { at: string; text: string }> };
const memo = g.__overlap ?? (g.__overlap = new Map());

function topicOf(r: Row): Topic {
  let m = memo.get(r.id);
  if (!m || m.at !== r.updated_at) {
    m = { at: r.updated_at, text: questionIn(peekText(r.id)) };
    memo.set(r.id, m);
  }
  const text = `${r.title} ${m.text}`;
  return { ...r, words: topicWords(text), text };
}

/** 수업들에 연결된 모둠의 보고서 (자유 문서 빼고) */
function classDocs(classIds: number[]): Topic[] {
  if (!classIds.length) return [];
  const rows = all<Row>(
    `SELECT d.id, d.team_id, t.name team, d.title, d.updated_at FROM docs d JOIN teams t ON t.id = d.team_id
     WHERE t.class_id IN (${classIds.map(() => "?").join(",")}) AND d.deleted_at IS NULL AND d.kind != 'free' ORDER BY d.id`,
    ...classIds,
  );
  return rows.map(topicOf);
}

/** 제목 속 사람 이름 가리기 (그 모둠 사람들 이름) */
function hideNames(title: string, teamId: number): string {
  const names = all<{ name: string }>("SELECT u.name FROM team_members m JOIN users u ON u.id = m.user_id WHERE m.team_id = ?", teamId)
    .map((x) => x.name.trim())
    .filter((x) => x.length >= 2);
  return names.reduce((t, n) => t.split(n).join("○○"), title);
}

export type Overlap = { inClass: boolean; items: { title: string; words: string[] }[]; angles: Angle[] };

/** 주제 글(제목 + 질문)과 비슷한 다른 모둠의 주제. skipTeams 의 보고서는 뺀다 */
function overlapFor(text: string, classIds: number[], skipTeams: number[], career: string): Overlap {
  const mine = topicWords(text);
  const hits = classDocs(classIds).filter((d) => !skipTeams.includes(d.team_id) && isSimilar(mine, d.words));
  const seen = new Set<string>();
  const items = hits
    .map((d) => ({ title: hideNames(d.title, d.team_id), words: shared(mine, d.words) }))
    .filter((x) => !seen.has(x.title) && seen.add(x.title))
    .slice(0, 8);
  return { inClass: classIds.length > 0, items, angles: items.length ? anglesFor(mine, hits.map((d) => d.text), career) : [] };
}

/** 문서 화면: 이 문서와 비슷한 같은 반 다른 모둠의 주제 */
export function docOverlap(docId: number, career: string): Overlap {
  const d = all<{ team_id: number; class_id: number | null; title: string }>(
    "SELECT d.team_id, t.class_id, d.title FROM docs d JOIN teams t ON t.id = d.team_id WHERE d.id = ?",
    docId,
  )[0];
  if (!d) return { inClass: false, items: [], angles: [] };
  const text = `${d.title} ${questionIn(peekText(docId))}`;
  return overlapFor(text, d.class_id ? [d.class_id] : [], [d.team_id], career);
}

/** 사람이 학생으로 있는 모둠과 그 모둠이 연결된 수업 */
export function myClassScope(userId: number): { classIds: number[]; teams: number[] } {
  const rows = all<{ id: number; class_id: number | null; role: string }>(
    "SELECT t.id, t.class_id, m.role FROM teams t JOIN team_members m ON m.team_id = t.id WHERE m.user_id = ?",
    userId,
  );
  const mine = rows.filter((r) => r.role !== "teacher");
  return { classIds: [...new Set(mine.map((r) => r.class_id).filter((x): x is number => !!x))], teams: rows.map((r) => r.id) };
}

/** 주제 찾기: 고를 주제 제목과 비슷한 우리 반 다른 모둠의 주제 */
export const pickOverlap = (title: string, scope: { classIds: number[]; teams: number[] }, career: string) =>
  overlapFor(title, scope.classIds, scope.teams, career);

export type Cluster = { words: string[]; docs: { docId: number; teamId: number; team: string; title: string }[] };

/** 선생님: 반 안에서 주제가 겹치는 묶음 (다른 모둠끼리, 두 모둠 이상) */
export function classClusters(classId: number): Cluster[] {
  const docs = classDocs([classId]);
  const up = docs.map((_, i) => i);
  const root = (i: number): number => (up[i] === i ? i : (up[i] = root(up[i])));
  for (let i = 0; i < docs.length; i++)
    for (let j = i + 1; j < docs.length; j++)
      if (docs[i].team_id !== docs[j].team_id && isSimilar(docs[i].words, docs[j].words)) up[root(i)] = root(j);
  const groups = new Map<number, Topic[]>();
  docs.forEach((d, i) => groups.set(root(i), [...(groups.get(root(i)) ?? []), d]));
  return [...groups.values()]
    .filter((g) => new Set(g.map((d) => d.team_id)).size >= 2)
    .map((g) => {
      // 묶음에서 두 번 이상 나온 낱말
      const count = new Map<string, number>();
      for (const d of g) for (const w of d.words) count.set(w, (count.get(w) ?? 0) + 1);
      const words = [...count].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).map(([w]) => w).slice(0, 4);
      return { words, docs: g.map((d) => ({ docId: d.id, teamId: d.team_id, team: d.team, title: d.title })) };
    })
    .sort((a, b) => b.docs.length - a.docs.length);
}

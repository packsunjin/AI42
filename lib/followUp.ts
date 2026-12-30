import "server-only";
import { all, db, get, logActivity } from "./db";
import { docText, initDoc, type DocRow } from "./docs";
import { headingLines } from "./docView";
import { careersOf } from "./careers";
import { ALL_TOPICS, questionOf, similarTo, topicBody, topicsFor, words, type Topic } from "./topics";
import { docSubject } from "./summary";
import { getTeamFor } from "./teams";
import { kindOf } from "./templates";
import { LIMITS, limitsFor, usePass } from "./plan";
import { publish } from "./events";

/*
 * 후속 탐구 잇기: 끝낸 보고서의 "한계와 더 해 볼 것"·결론 칸을 읽고 다음 주제 2~3개를 규칙으로 고른다.
 * 깊게 = 같은 질문을 조건·횟수를 늘려서, 넓게 = 비슷한 다른 주제, 진로로 = 내 진로와 잇는 주제.
 * 이어서 만든 보고서는 docs.prev_doc_id 로 앞 보고서를 가리키고, 첫 칸에 앞 보고서 제목과 한 줄 결과를 적는다.
 */

export type FollowKind = "깊게" | "넓게" | "진로로";
export type FollowIdea = { kind: FollowKind; title: string; why: string; subject: string };
export type FollowUps = { prev: { id: number; title: string; result: string }; ideas: FollowIdea[] };

const LIMIT_CELL = /한계|더 해 볼|더 알아보|오차|고칠 점|후속|생긴 질문|아쉬운/;
const RESULT_CELLS = [/^결론/, /해석/, /알아낸 것|배운 점|내 생각/, /^결과/];
const WISH = /더\s*알아보|후속|다음에는|앞으로|추가로|해\s*보고\s*싶|싶다|싶었다|필요하다|아쉬|못했|부족/;

/** 소제목마다 그 아래 글 */
function cells(text: string): { title: string; body: string }[] {
  const lines = text.split("\n");
  const heads = headingLines(text);
  const out: { title: string; body: string[] }[] = [];
  lines.forEach((l, i) => {
    if (heads.has(i)) out.push({ title: l.trim().replace(/^#{1,3}\s/, ""), body: [] });
    else if (out.length && l.trim()) out[out.length - 1].body.push(l.trim());
  });
  return out.map((c) => ({ title: c.title, body: c.body.join(" ") }));
}

const sentences = (t: string) => t.split(/(?<=[.!?。])\s+/).map((s) => s.trim()).filter((s) => s.length >= 6);
const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);

/** "다음에는 온도를 더 잘게 나누어 재 보고 싶다." → "온도를 더 잘게 나누어 재 보기" */
export function wishTitle(s: string): string {
  let t = s.replace(/[.!?。]+$/, "").trim();
  t = t.replace(/^(다음에는|다음에|앞으로는?|추가로|또한|그리고|후속 탐구로는?|후속으로는?|기회가 된다면|시간이 있다면)\s*/, "");
  t = t.replace(/(보|하|알아보|비교하|조사하|만들어\s*보)고\s*싶(다|었다|어요|음)$/, (_m, v: string) => (v.replace(/\s/g, "") === "보" ? "보기" : v.replace(/\s/g, "") + "기"));
  t = t.replace(/(할|볼)\s*(것이다|예정이다|계획이다)$/, (_m, v: string) => (v === "볼" ? "보기" : "하기"));
  t = t.replace(/(이|가)?\s*필요하다$/, "");
  return /[기]$/.test(t) && t.length <= 60 ? t : "";
}

/** 끝낸 보고서에서 앞 보고서 한 줄 결과와 다음 주제들 */
export function followUps(doc: DocRow, career: string): FollowUps {
  const text = docText(doc.id);
  const cs = cells(text);
  const limit = cs.filter((c) => LIMIT_CELL.test(c.title)).map((c) => c.body).join(" ");
  let result = "";
  for (const re of RESULT_CELLS) {
    const c = cs.find((x) => re.test(x.title) && x.body);
    if (c) {
      result = cut(sentences(c.body)[0] ?? c.body, 90);
      break;
    }
  }
  const team = getTeamFor(doc.team_id, doc.creator_id)?.name ?? "";
  const subject = docSubject(doc.id, team, doc.title);
  const key = [...words(`${doc.title} ${limit} ${result}`)].filter((w) => w.length >= 2).slice(0, 8);
  const ideas: FollowIdea[] = [];
  const seen = new Set([doc.title]);
  const push = (i: FollowIdea) => {
    if (!i.title || seen.has(i.title) || ideas.length >= 3) return;
    seen.add(i.title);
    ideas.push({ ...i, title: cut(i.title, 100), why: cut(i.why, 90) });
  };

  // 깊게: 내가 남긴 "더 해 볼 것" 문장을 그대로 주제로. 바람이 아니면 조건을 늘려 다시
  const said = sentences(limit).filter((s) => WISH.test(s));
  const wish = said.map(wishTitle).find(Boolean);
  if (wish) push({ kind: "깊게", title: wish, why: said.find((s) => wishTitle(s) === wish)!, subject });
  else if (key[0]) push({ kind: "깊게", title: `${key[0]} 조건을 더 늘려 반복해 재 보기`, why: said[0] ?? (result || "같은 질문을 더 정확하게"), subject });

  // 넓게: 낱말이 겹치는 다른 주제 (주제 찾기의 비슷한 주제)
  const me: Topic = { title: `${doc.title} ${key.join(" ")}`, how: `${limit} ${result}`, next: "", level: "", days: "", need: "", point: "", subject, career: "" };
  for (const t of similarTo(me, 4)) push({ kind: "넓게", title: t.title, why: `${t.subject} 비슷한 주제`, subject: t.subject });

  // 진로로: 내 진로의 주제 가운데 낱말이 가장 많이 겹치는 것
  for (const c of careersOf(career)) {
    const list = topicsFor(ALL_TOPICS.some((t) => t.subject === subject) ? subject : "통합과학", c);
    const score = (t: Topic) => [...words(t.title + " " + t.how)].filter((w) => key.includes(w)).length;
    const best = [...list].sort((a, b) => score(b) - score(a))[0];
    if (best) push({ kind: "진로로", title: best.title, why: `${c} 진로와 잇기`, subject: best.subject || subject });
  }
  if (ideas.length < 2 && key[1]) push({ kind: "넓게", title: `${key[0]}${key[0] === key[1] ? "" : "와 " + key[1]}의 관계를 다른 대상으로 알아보기`, why: "다른 대상으로 넓히기", subject });
  return { prev: { id: doc.id, title: doc.title, result }, ideas };
}

/** 이어서 보고서 만들기. 성공하면 새 문서 번호, 아니면 까닭 */
export function makeFollowUp(doc: DocRow, userId: number, career: string, i: number, title: string): number | string {
  const f = followUps(doc, career);
  const idea = f.ideas[i];
  if (!idea) return "고른 주제를 찾을 수 없어요.";
  const name = (title.trim() || idea.title).slice(0, 100);
  const { n } = db.prepare("SELECT COUNT(*) AS n FROM docs WHERE team_id = ? AND deleted_at IS NULL").get(doc.team_id) as { n: number };
  if (n >= limitsFor(doc.team_id).docs) return `무료 모둠은 문서를 ${LIMITS.free.docs}개까지 만들 수 있어요. 모둠 패스를 사면 제한 없이 만들 수 있어요.`;
  if (n >= LIMITS.free.docs) usePass(doc.team_id);

  const kind = kindOf(doc.kind === "free" ? "inquiry" : doc.kind);
  const topic = ALL_TOPICS.find((t) => t.title === idea.title);
  let body = topic ? topicBody(kind.body, topic) : kind.body;
  const ym = doc.created_at.slice(0, 7).replace("-", ".");
  const cite = [`앞선 탐구: 「${doc.title}」 (${ym})`, ...(f.prev.result ? [`그때 알아낸 것: ${f.prev.result}`] : []), `이어서 궁금해진 것: ${idea.why}`].join("\n");
  const lines = body.split("\n");
  const put = (re: RegExp, v: string) => {
    const k = lines.findIndex((l) => re.test(l.trim()));
    if (k < 0 || lines[k + 1] !== "") return false;
    lines.splice(k + 1, 0, v);
    return true;
  };
  put(/^(탐구 주제|탐구 질문|실험 제목)/, /^실험 제목/.test(kind.body) ? name : questionOf(name));
  if (!put(/^(어떤 수업, 어떤 질문에서 시작했나|왜 궁금했나|이 책을 고른 까닭|가설)/, cite)) lines.unshift(cite, "");
  body = lines.join("\n");

  const { lastInsertRowid } = db
    .prepare("INSERT INTO docs (team_id, title, creator_id, kind, prev_doc_id) VALUES (?, ?, ?, ?, ?)")
    .run(doc.team_id, name, userId, kind.id, doc.id);
  const id = Number(lastInsertRowid);
  initDoc(id, body);
  logActivity(doc.team_id, userId, "doc.create", name);
  publish(doc.team_id, { type: "docs" });
  return id;
}

/** 이어진 보고서 쌍 (앞 → 뒤). ids 가운데서만 */
export function followLinks(ids: number[]): { from: number; to: number }[] {
  if (!ids.length) return [];
  return all<{ from: number; to: number }>(
    `SELECT prev_doc_id AS "from", id AS "to" FROM docs WHERE deleted_at IS NULL AND prev_doc_id IS NOT NULL AND id IN (${ids.map(() => "?").join(",")})`,
    ...ids,
  ).filter((l) => ids.includes(l.from));
}

/** 이 보고서의 앞 보고서 (없거나 지웠으면 null) */
export const prevOf = (docId: number) =>
  get<{ id: number; title: string }>("SELECT p.id, p.title FROM docs d JOIN docs p ON p.id = d.prev_doc_id WHERE d.id = ? AND p.deleted_at IS NULL", docId) ?? null;


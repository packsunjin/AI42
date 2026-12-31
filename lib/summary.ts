import "server-only";
import { get } from "./db";
import { authorship, getDoc, listDocs, peekText, type DocRow } from "./docs";
import { headingLines } from "./docView";
import { fitJosa } from "./josa";
import { keywords } from "./keywords";
import { doneTasks } from "./tasks";
import { listMembers, listTeams } from "./teams";
import { kindOf } from "./templates";

/*
 * 선생님께 낼 활동 요약(세특 참고자료)과 내 탐구 흐름. 내가 쓴 글에서 규칙으로 문장을 고른다 (AI 없음).
 * 동기, 내가 한 일, 잰 수치·근거, 배운 점, 후속 탐구.
 */

export type SlotId = "motive" | "did" | "numbers" | "learned" | "next";
export const SLOTS: { id: SlotId; name: string; ask: string }[] = [
  { id: "motive", name: "동기", ask: "이 탐구를 왜 하게 됐나요? 궁금했던 점을 한 줄로 적어요." },
  { id: "did", name: "내가 한 일", ask: "내가 맡아서 한 일은 무엇인가요?" },
  { id: "numbers", name: "과정에서 잰 수치·근거", ask: "직접 잰 값이나 찾은 근거가 있나요? 숫자로 적어요." },
  { id: "learned", name: "배운 점", ask: "하고 나서 새로 알게 된 것은 무엇인가요?" },
  { id: "next", name: "후속 탐구", ask: "더 알아보고 싶은 것은 무엇인가요?" },
];

const RULES: Record<Exclude<SlotId, "did" | "numbers">, RegExp> = {
  motive: /계기|궁금|의문|호기심|관심을\s*가|관심이\s*생|동기|알아보고자|알아보기\s*위해|시작하게/,
  learned: /알게\s*되었|알게\s*됐|알\s*수\s*있었|배웠|배울\s*수|깨달|느꼈|이해하게|새롭게\s*알/,
  next: /더\s*알아보|후속|다음에는|앞으로|추가로|해\s*보고\s*싶|탐구하고\s*싶|알아보고\s*싶|확장/,
};
const NUMBER = /\d/;
const MEASURE = /측정|결과|%|퍼센트|평균|증가|감소|높|낮|[0-9]\s*(?:도|℃|°C|cm|mm|m|g|kg|mg|ml|mL|L|초|분|시간|회|번|배|개|명|ppm|pH)/;
const DEED = /조사|실험|측정|설계|만들|제작|비교|분석|정리|발표|그래프|표로|찾아|읽고|설문|인터뷰|계산|관찰/;
const FINISH = /[다요음함임됨]\.?$|[.!?]$/;

/** 글을 문장으로. 소제목 줄과 너무 짧은 줄은 뺀다 */
function sentencesOf(text: string): string[] {
  const heads = headingLines(text);
  return text
    .split("\n")
    .filter((l, i) => !heads.has(i))
    .flatMap((l) => l.split(/(?<=[.!?。])\s+/))
    .map((s) => s.trim().replace(/^[-*•·]\s*/, ""))
    .filter((s) => s.replace(/\s/g, "").length >= 8 && FINISH.test(s) && !/^\[|^\|/.test(s));
}

/** 문서에서 내가 쓴 부분: 내가 쓴 칸(내 글자가 3분의 1 넘는 칸)의 글 전체, 칸이 없으면 내가 친 글자들 */
export function myPart(docId: number, userId: number) {
  const runs = authorship(docId);
  const text = runs.map((r) => r.text).join("");
  const owner = runs.flatMap((r) => Array<number | null>(r.text.length).fill(r.userId));
  const heads = headingLines(text);
  const parts: { title: string; text: string; mine: number; people: number }[] = [];
  let at = 0;
  let cur: (typeof parts)[number] = { title: "", text: "", mine: 0, people: 0 };
  parts.push(cur);
  text.split("\n").forEach((line, i) => {
    if (heads.has(i)) parts.push((cur = { title: line.trim().replace(/^#{1,3}\s/, ""), text: "", mine: 0, people: 0 }));
    else {
      cur.text += line + "\n";
      for (let j = 0; j < line.length; j++) {
        if (!/\S/.test(line[j])) continue;
        const o = owner[at + j];
        if (o !== null) cur.people++;
        if (o === userId) cur.mine++;
      }
    }
    at += line.length + 1;
  });
  const mine = parts.filter((p) => p.mine >= 15 && p.mine * 3 >= p.people);
  const typed = runs.filter((r) => r.userId === userId).map((r) => r.text).join("\n");
  return {
    all: text,
    titles: mine.map((p) => p.title.replace(/\s*[([].*$/, "").replace(/^\(?\d{1,2}[.)](?!\d)\s*/, "").replace(/[:：]$/, "")).filter(Boolean),
    text: mine.length ? mine.map((p) => p.text).join("\n") : typed,
    chars: runs.filter((r) => r.userId === userId).reduce((n, r) => n + r.text.replace(/\s/g, "").length, 0),
    /** 사람이 친 글자 (양식·주제에서 미리 채운 글, 서버가 넣은 글은 빼고) */
    typed: runs.filter((r) => r.userId !== null).reduce((n, r) => n + r.text.replace(/\s/g, "").length, 0),
  };
}

export type Summary = { slots: Record<SlotId, string>; titles: string[]; chars: number };

/** 칸마다 처음 채워 둘 글 */
export function summaryOf(doc: DocRow, userId: number): Summary {
  const p = myPart(doc.id, userId);
  const ss = sentencesOf(p.text);
  const used = new Set<string>();
  const pick = (re: RegExp, n: number) => {
    const out = ss.filter((s) => re.test(s) && !used.has(s)).slice(0, n);
    out.forEach((s) => used.add(s));
    return out.join(" ");
  };
  const motive = pick(RULES.motive, 1);
  const next = pick(RULES.next, 1);
  const learned = pick(RULES.learned, 2);
  const numbers = ss.filter((s) => NUMBER.test(s) && MEASURE.test(s) && !used.has(s)).slice(0, 3);
  numbers.forEach((s) => used.add(s));
  const tasks = doneTasks(doc.team_id)
    .filter((t) => t.user_id === userId)
    .map((t) => t.title.trim())
    .filter(Boolean)
    .slice(0, 4);
  const did = [
    p.titles.length ? `${p.titles.join(", ")} 칸을 맡아 썼다.` : "",
    tasks.length ? `${tasks.join(", ")}${fitJosa(tasks[tasks.length - 1], "을")} 맡아 끝냈다.` : "",
    pick(DEED, 2),
  ]
    .filter(Boolean)
    .join(" ");
  return { slots: { motive, did, numbers: numbers.join(" "), learned, next }, titles: p.titles, chars: p.chars };
}

/* ---------- 내 탐구 흐름 ---------- */

/** 어느 탐구에나 나오는 말은 이어짐으로 안 본다 */
const PLAIN = new Set("실험 결과 탐구 보고서 조사 분석 고찰 결론 서론 동기 목적 방법 과정 자료 측정 변인 가설 참고 문헌 느낀 배운 모둠 활동".split(" "));

export type StoryItem = {
  id: number;
  team: string;
  teamId: number;
  title: string;
  kind: string;
  day: string;
  words: string[];
  next: string;
};
export type Link = { from: number; to: number; words: string[] };

export function myStory(userId: number): { items: StoryItem[]; links: Link[] } {
  const items: StoryItem[] = [];
  for (const t of listTeams(userId)) {
    const members = listMembers(t.id);
    if (members.find((m) => m.id === userId)?.role === "teacher") continue;
    const names = members.map((m) => m.name);
    for (const d of listDocs(t.id)) {
      const p = myPart(d.id, userId);
      if (p.chars < 15 && d.creator_id !== userId) continue;
      const base = p.text.replace(/\s/g, "").length >= 30 ? p.text : p.all;
      const words = [...new Set(keywords(base, 14, names).flatMap((k) => k.word.split(" ")))]
        .filter((w) => w.length > 1 && !PLAIN.has(w))
        .slice(0, 6);
      const said = sentencesOf(p.text).find((s) => RULES.next.test(s)) ?? "";
      items.push({
        id: d.id,
        team: t.name,
        teamId: t.id,
        title: d.title,
        kind: kindOf(d.kind).label,
        day: d.created_at.slice(0, 10),
        words,
        next: said || nextTopic(words),
      });
    }
  }
  items.sort((a, b) => a.day.localeCompare(b.day) || a.id - b.id);
  const links: Link[] = [];
  items.forEach((b, j) => {
    for (let i = 0; i < j; i++) {
      const words = items[i].words.filter((w) => b.words.includes(w));
      if (words.length) links.push({ from: items[i].id, to: b.id, words });
    }
  });
  return { items, links };
}

/** 키워드로 지은 후속 주제 한 줄 */
function nextTopic(w: string[]): string {
  if (w.length >= 2) return `${w[0]}${fitJosa(w[0], "과")} ${w[1]}의 관계를 조건을 바꿔 다시 재 보기`;
  if (w.length === 1) return `${w[0]}${fitJosa(w[0], "을")} 다른 방법으로 다시 알아보기`;
  return "";
}

/* ---------- 생기부 점검표 (/check) ---------- */

/** 모둠 이름이나 제목에 나온 말로 과목을 짐작한다. 못 찾으면 모둠 이름 */
const SUBJECTS: [RegExp, string][] = [
  [/생명|생물/, "생명과학"],
  [/화학/, "화학"],
  [/물리/, "물리학"],
  [/지구|지학/, "지구과학"],
  [/통합\s*과학|통과/, "통합과학"],
  [/통합\s*사회|통사/, "통합사회"],
  [/과학/, "과학"],
  [/수학|미적|확통|기하/, "수학"],
  [/국어|문학|독서|화작|언매/, "국어"],
  [/영어/, "영어"],
  [/한국사|역사|세계사|동아시아/, "역사"],
  [/윤리|도덕/, "윤리"],
  [/지리/, "지리"],
  [/경제/, "경제"],
  [/정치|법/, "정치와 법"],
  [/사회/, "사회"],
  [/정보|코딩|프로그래밍/, "정보"],
  [/기술|가정/, "기술·가정"],
  [/미술/, "미술"],
  [/음악/, "음악"],
  [/체육/, "체육"],
  [/보건/, "보건"],
];
export function subjectOf(team: string, title: string): string {
  for (const s of [team, title]) for (const [re, name] of SUBJECTS) if (re.test(s)) return name;
  return team;
}

/** 글의 "과목과 단원" 칸에 적은 과목 (같은 줄 뒤나 바로 아래 줄). 없으면 "" */
export function subjectInText(text: string): string {
  const lines = text.split("\n");
  const i = lines.findIndex((l) => /^#{0,3}\s*과목과 단원/.test(l.trim()));
  if (i < 0) return "";
  const rest = lines[i].trim().replace(/^#{0,3}\s*과목과 단원\s*(\([^)]*\))?\s*[:：-]?\s*/, "");
  const heads = headingLines(text);
  const next = i + 1 < lines.length && !heads.has(i + 1) ? lines[i + 1] : "";
  const v = (rest || next).trim();
  if (!v) return "";
  for (const [re, name] of SUBJECTS) if (re.test(v)) return name;
  const w = v.split(/[\s,·\-–(/]/)[0].trim();
  return w.length >= 2 && w.length <= 12 ? w : "";
}

/** 문서 하나의 과목: "과목과 단원" 칸 → 수업 이름(모둠이 수업에 이어져 있으면) → 모둠 이름·제목 (lib/calendar.ts 와 같은 짐작) */
export function docSubject(docId: number, team: string, title: string): string {
  try {
    const own = subjectInText(peekText(docId));
    if (own) return own;
  } catch {
    /* 글을 못 읽으면 이름으로 */
  }
  const klass = get<{ name: string }>(
    "SELECT c.name FROM docs d JOIN teams t ON t.id = d.team_id JOIN classes c ON c.id = t.class_id WHERE d.id = ?",
    docId,
  )?.name;
  return subjectOf(klass ? `${klass} ${team}` : team, title);
}

const CAREER = /진로|꿈|되고\s*싶|희망|학과|전공|직업|직무/;
/** 진로 칸에 적은 말: "식품공학자" → 식품공학자, 식품공학 */
function careerWords(career: string): string[] {
  return [...new Set(career.split(/[\s,./·]+/).flatMap((w) => (w.length >= 3 ? [w, w.slice(0, -1)] : w.length === 2 ? [w] : [])))];
}

export type CheckRow = {
  id: number;
  title: string;
  team: string;
  subject: string;
  kind: string;
  career: boolean;
  numbers: number;
  next: boolean;
  share: number; // 내 몫 %
  start: Record<SlotId, string>; // 처음 채워 둘 활동 요약
};

export function myCheck(userId: number, career: string) {
  const { items, links } = myStory(userId);
  const cw = careerWords(career);
  const rows: CheckRow[] = [];
  for (const i of items) {
    const doc = getDoc(i.id);
    if (!doc) continue;
    const p = myPart(doc.id, userId);
    const base = p.text.replace(/\s/g, "").length >= 30 ? p.text : p.all;
    const ss = sentencesOf(base);
    const said = ss.join(" ");
    const total = p.typed; // 미리 채운 양식 글은 누구 몫도 아니다
    rows.push({
      id: i.id,
      title: i.title,
      team: i.team,
      subject: docSubject(i.id, i.team, i.title),
      kind: i.kind,
      career: CAREER.test(said) || cw.some((w) => said.includes(w)),
      numbers: ss.filter((s) => NUMBER.test(s) && MEASURE.test(s)).length,
      next: ss.some((s) => RULES.next.test(s)) || links.some((l) => l.from === i.id),
      share: total ? Math.min(100, Math.round((p.chars / total) * 100)) : 0,
      start: summaryOf(doc, userId).slots,
    });
  }
  const followed = new Set(links.map((l) => l.to)).size;
  const todo: { text: string; href: string }[] = [];
  if (!career.trim() && rows.length) todo.push({ text: "설정에서 진로 적기", href: "/settings" });
  for (const r of rows) if (!r.career) todo.push({ text: `${r.title} 보고서에 진로 연결 한 줄 넣기`, href: `/docs/${r.id}` });
  for (const r of rows) if (!r.numbers) todo.push({ text: `${r.title} 보고서에 잰 값이나 근거 수치 한 줄 넣기`, href: `/docs/${r.id}` });
  for (const r of rows) if (!r.next) todo.push({ text: `${r.title} 보고서에 후속 탐구 한 줄 넣기`, href: `/docs/${r.id}` });
  return { rows, followed, todo: todo.slice(0, 3) };
}

import { blocksOf, chartData, isMarker, type ChartData, type ChartKind } from "./blocks";
import { HEADING_STYLE, headingLines, limitOf } from "./docView";
import { HEADING_LINES } from "./templates";

/*
 * 완성본. 문서의 글을 제목 번호, 표·그림 번호가 붙은 보고서 모양으로 바꾼다.
 * 화면(components/Paper.tsx), 한글(lib/hwpx.ts), 워드(lib/docx.ts), PDF(lib/pdf.ts), PPT(lib/deck.ts)가 모두 이것을 쓴다.
 */

export type Cover = {
  look: "top" | "page" | "none"; // 제목을 첫 장 위에, 표지를 따로, 제목 없이
  title: string;
  sub: string;
  subject: string;
  team: string;
  who: string; // 한 줄에 한 명: "20315 김민수"
  teacher: string;
  date: string;
  font: "batang" | "dotum";
  size: number; // pt
  formal: boolean; // 양식 제목을 보고서 말로
  numbers: boolean; // 제목에 번호
  ai: boolean; // AI 활용 내역 자동으로 넣기
  otherAi: string; // 글자리 밖에서 쓴 AI
  file: string; // 받을 파일 이름. 비우면 제목
};

export const COVER: Cover = {
  look: "top", title: "", sub: "", subject: "", team: "", who: "", teacher: "", date: "",
  font: "batang", size: 11, formal: true, numbers: true, ai: true, otherAi: "", file: "",
};

/** 저장된 것이나 받은 것에서 아는 항목만, 알맞은 모양으로 */
export function readCover(raw: unknown): Cover {
  const x = (typeof raw === "string" ? safe(raw) : raw) as Record<string, unknown> | null;
  const s = (k: keyof Cover, max: number) => (typeof x?.[k] === "string" ? (x[k] as string).slice(0, max) : (COVER[k] as string));
  const b = (k: keyof Cover) => (typeof x?.[k] === "boolean" ? (x[k] as boolean) : (COVER[k] as boolean));
  return {
    look: ["top", "page", "none"].includes(x?.look as string) ? (x!.look as Cover["look"]) : COVER.look,
    title: s("title", 120), sub: s("sub", 120), subject: s("subject", 80), team: s("team", 80), who: s("who", 600), teacher: s("teacher", 60), date: s("date", 40),
    font: x?.font === "dotum" ? "dotum" : "batang",
    size: [10, 11, 12].includes(x?.size as number) ? (x!.size as number) : COVER.size,
    formal: b("formal"), numbers: b("numbers"), ai: b("ai"), otherAi: s("otherAi", 300), file: s("file", 100),
  };
}
const safe = (s: string) => {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
};

export type PaperBlock =
  | { t: "h1"; text: string }
  | { t: "h2"; text: string }
  | { t: "p"; text: string }
  | { t: "li"; mark: string; text: string }
  | { t: "table"; n: number; title: string; rows: string[][]; left: boolean[] } // left: 글이 긴 칸은 왼쪽 정렬
  | { t: "chart"; n: number; title: string; kind: ChartKind; data: ChartData }
  | { t: "photo"; n: number; title: string; name: string };
export type PaperSection = { title: string; source: string; blocks: PaperBlock[] }; // source: 문서에 적힌 제목 그대로
export type Paper = { title: string; sections: PaperSection[]; empty: string[]; hidden: string[]; tables: number; figures: number };

/** 양식의 친근한 제목 → 선생님께 내는 보고서의 제목 */
const FORMAL: Record<string, string> = {
  "어떤 수업, 어떤 질문에서 시작했나": "탐구 동기",
  결과: "탐구 결과",
  "더 알아보고 싶은 것": "후속 탐구",
  "과목과 단원": "관련 교과와 단원",
  "왜 궁금했나, 이미 알려진 것": "탐구 동기와 배경",
  "탐구 방법과 역할 나누기": "탐구 방법과 역할",
  "알아낸 것": "탐구 결과",
  "내 생각과 해석": "결과 해석",
  "한계와 더 해 볼 것": "한계와 후속 탐구",
  변인: "변인 통제",
  "오차가 생긴 까닭과 고칠 점": "오차 원인과 개선점",
  "책 제목, 지은이, 출판사": "책 정보",
  "이 책을 고른 까닭": "선정 이유",
  "핵심 내용 요약": "내용 요약",
  "인상 깊은 부분과 그 까닭": "인상 깊은 부분",
  "책을 읽고 생긴 질문": "책에서 생긴 질문",
  "더 찾아본 것": "추가 탐구",
  "생각이 어떻게 달라졌나": "생각의 변화",
  "주제와 고른 까닭": "주제와 선정 이유",
  "수업에서 배운 개념과 이어지는 곳": "교과 개념과의 연결",
  "조사하거나 실험한 방법": "탐구 방법",
  "내가 맡은 역할과 직접 한 일": "맡은 역할과 한 일",
};
/** 우리끼리 보는 칸이라 제출본에서는 뺀다 */
const MEMO = /^과제와 조건/;
const TITLE_SECTION = /^(실험 제목|탐구 제목|보고서 제목|제목)$/;

export const withoutHint = (title: string) => title.replace(/^#{1,3}\s*/, "").replace(/\s*[([][^()[\]]*[)\]]\s*\.?$/, "").trim() || title.trim();
const bare = (title: string) => withoutHint(title).replace(/^(\(?\d{1,2}[.)](?!\d)|[①-⑳]|[■□●◆▶※]|[가-하][.)])\s*/, "").replace(/^\[(.+)\]$/, "$1");
export const formalTitle = (title: string, kind = "") => {
  const b = bare(title);
  return b === "결과" && kind === "experiment" ? "실험 결과" : (FORMAL[b] ?? b);
};

const LIST = /^\s*([-•*·–▪○●✓]|\(?\d{1,2}[.)]|[①-⑳]|[가-하][.)])\s+(\S.*)$/;
const tidy = (s: string) => s.replace(/\*\*(.+?)\*\*/g, "$1").replace(/\s+$/, "");

export function paperOf(text: string, o: { kind: string; title: string; cover: Cover; ai?: string }): Paper {
  const { cover } = o;
  const lines = text.split("\n");
  const heads = headingLines(text);
  const blocks = new Map(blocksOf(text).map((b) => [b.from, b]));
  const styles: string[] = [];
  let tables = 0;
  let figures = 0;
  let title = cover.title.trim();
  const empty: string[] = [];
  const hidden: string[] = [];

  // 1. 소제목마다 나눈다
  type Raw = { source: string; level: number; own: boolean; blocks: PaperBlock[] };
  const raws: Raw[] = [{ source: "", level: 0, own: false, blocks: [] }];
  for (let i = 0; i < lines.length; i++) {
    const cur = raws[raws.length - 1];
    const line = tidy(lines[i]);
    const b = blocks.get(i);
    if (b) {
      if (b.t === "photo") cur.blocks.push({ t: "photo", n: ++figures, title: b.title, name: b.name });
      else {
        cur.blocks.push({ t: "table", n: ++tables, title: b.title, rows: b.rows, left: b.rows[0].map((_, c) => Math.max(...b.rows.slice(1).map((r) => r[c].length)) > 14) });
        for (const c of b.charts) {
          const data = chartData(b, c);
          if (data) cur.blocks.push({ t: "chart", n: ++figures, title: c.title || b.title, kind: c.kind, data });
        }
      }
      i = b.to;
    } else if (heads.has(i)) {
      const style = /^#+/.test(line) ? line.match(/^#+/)![0] : HEADING_STYLE(line);
      if (!styles.includes(style)) styles.push(style);
      // 양식 제목은 늘 큰 제목. 나머지는 나온 차례대로 큰 것부터
      const rank = styles[0] === "양식" ? styles.indexOf(style) + 1 : styles.filter((s) => s !== "양식").indexOf(style) + 1;
      raws.push({ source: line.trim(), level: style.startsWith("#") ? style.length : style === "양식" ? 1 : rank, own: /^#*\s*(\(?\d{1,2}[.)]|[①-⑳]|[가-하][.)])/.test(line.trim()), blocks: [] });
    } else if (line.trim() && !isMarker(line)) {
      const li = line.match(LIST);
      if (li) cur.blocks.push({ t: "li", mark: /^[-*·–▪○●✓•]$/.test(li[1]) ? "•" : li[1], text: li[2].trim() });
      else cur.blocks.push({ t: "p", text: line.trim() });
    }
  }
  // "# 제목" 하나 아래에 "## 1. 서론"이 이어지면 맨 위 것은 칸이 아니라 제목이다 (챗GPT가 이렇게 쓴다)
  const high = Math.min(...raws.filter((r) => r.level > 0).map((r) => r.level));
  const head = raws.filter((r) => r.level === high);
  if (head.length === 1 && raws.find((r) => r.level > 0) === head[0] && !head[0].blocks.length && !head[0].own && raws.filter((r) => r.level > high).length > 1) {
    title ||= withoutHint(head[0].source);
    raws.splice(raws.indexOf(head[0]), 1);
  }
  const tops = raws.filter((r) => r.level > 0).map((r) => r.level);
  const top = tops.length ? Math.min(...tops) : 1;
  const numbers = cover.numbers && !raws.some((r) => r.own && r.level === top); // 글에 이미 번호가 있으면 그대로 둔다

  // 맨 앞에 제목처럼 한 줄만 있으면 그것이 제목이다 (AI가 써 준 초안은 보통 이렇다)
  const lead = raws[0].blocks;
  if (raws.length > 1 && lead.length === 1 && lead[0].t === "p" && lead[0].text.length <= 45 && !/[다요음함][.!]?$/.test(lead[0].text)) {
    title ||= lead[0].text.replace(/^["'「『<]|["'」』>]$/g, "");
    raws.shift();
  } else if (!lead.length) raws.shift();

  // 2. 큰 제목 아래로 모으고, 빈 칸은 빼고, 번호를 붙인다
  const sections: PaperSection[] = [];
  let n = 0;
  const filled = (from: number) => {
    // 바로 아래가 비어도, 그 아래 작은 제목에 글이 있으면 빈 칸이 아니다
    for (let k = from; k < raws.length && (k === from || raws[k].level > raws[from].level); k++) if (raws[k].blocks.length) return true;
    return false;
  };
  const aiLines = cover.ai && o.ai ? o.ai.split("\n").filter(Boolean) : [];
  const aiBlocks = (): PaperBlock[] => aiLines.map((l) => (l.startsWith("- ") ? { t: "li", mark: "•", text: l.slice(2) } : { t: "p", text: l }));
  raws.forEach((r, i) => {
    const name = r.level ? bare(r.source) : "";
    if (/^AI 활용/.test(name) && !r.blocks.length) r.blocks = aiBlocks();
    if (r.level && !filled(i)) return void (/^AI 활용/.test(name) || empty.push(withoutHint(r.source))); // AI 칸은 완성본 화면에서 따로 묻는다
    if (MEMO.test(name)) return void hidden.push(name);
    if (TITLE_SECTION.test(name) && r.blocks[0]?.t === "p") {
      title ||= r.blocks[0].text;
      if (r.blocks.length === 1) return;
    }
    if (/참고|출처/.test(name) && r.level) r.blocks = r.blocks.map((b, k) => (b.t === "p" ? { t: "li", mark: `[${k + 1}]`, text: b.text } : b));
    if (!r.level || r.level === top || !sections.length) {
      const clean = !r.level ? "" : cover.formal && (HEADING_LINES.has(r.source) || limitOf(r.source)) ? formalTitle(r.source, o.kind) : withoutHint(r.source).replace(/^\[(.+)\]$/, "$1");
      const text = clean && numbers ? `${++n}. ${clean.replace(/^[■□●◆▶※]\s*/, "")}` : clean;
      sections.push({ title: text, source: r.source, blocks: text ? [{ t: "h1", text }, ...r.blocks] : r.blocks });
    } else sections[sections.length - 1].blocks.push({ t: "h2", text: withoutHint(r.source) }, ...r.blocks);
  });
  if (aiLines.length && !sections.some((s) => /AI 활용/.test(s.title)) && !raws.some((r) => /^AI 활용/.test(bare(r.source)))) {
    const text = numbers && n ? `${++n}. AI 활용 내역` : "AI 활용 내역";
    sections.push({ title: text, source: "", blocks: [{ t: "h1", text }, ...aiBlocks()] });
  }
  return { title: title || o.title, sections, empty, hidden, tables, figures };
}

/** 표와 그림의 이름표 */
export const captionOf = (b: { t: string; n: number; title: string }) => `<${b.t === "table" ? "표" : "그림"} ${b.n}>${b.title ? ` ${b.title}` : ""}`;

/** 복사할 글: 소제목 빼고 내용만. 표는 엑셀에 붙일 수 있게 탭으로 */
export function sectionText(s: PaperSection): string {
  return s.blocks
    .slice(s.title ? 1 : 0)
    .map((b) =>
      b.t === "table" ? `${captionOf(b)}\n${b.rows.map((r) => r.join("\t")).join("\n")}` : b.t === "chart" || b.t === "photo" ? captionOf(b) : b.t === "li" ? `${b.mark} ${b.text}` : b.text,
    )
    .join("\n");
}

/** 표지나 첫 장 위에 적는 것들 */
export const names = (c: Cover) => c.who.split("\n").map((s) => s.trim()).filter(Boolean);
export const coverLines = (c: Cover): [string, string][] =>
  ([["과목", c.subject], ["모둠", c.team], ["이름", names(c).join(", ")], ["선생님", c.teacher], ["날짜", c.date]] as [string, string][]).filter(([, v]) => v.trim());

/* ---------- 한글·워드·PDF·PPT가 같이 쓰는 것 ---------- */

export type Pic = { data: Uint8Array; ext: "png" | "jpg"; w: number; h: number };
export type Pics = Map<PaperBlock, Pic>; // 그래프와 사진

/** XML 에 넣을 글 */
export const esc = (s: string) =>
  // eslint-disable-next-line no-control-regex
  s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** 글자 폭 어림 (한글 1, 영문·숫자 0.55) */
export const widthOf = (s: string) => [...s].reduce((n, ch) => n + (/[\u1100-\u11ff\u2e80-\ud7ff\uf900-\uffdf]/.test(ch) ? 1 : 0.55), 0);
/** 표의 칸 폭: 글이 긴 칸은 넓게. 다 더하면 1 */
export function columnShares(rows: string[][]): number[] {
  const want = rows[0].map((_, c) => Math.min(20, Math.max(4, ...rows.map((r) => widthOf(r[c])))));
  const sum = want.reduce((a, b) => a + b, 0);
  return want.map((w) => w / sum);
}

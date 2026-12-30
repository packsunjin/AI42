// 과목별 세특 맞추기 (/record/fit). 고른 조각을 이어 한 글로, NEIS 바이트 한도에 맞게 덜 중요한 말부터 뺀다 (규칙만, AI 없음).
import { countText } from "./neis";

export type PieceKind = "motive" | "did" | "numbers" | "learned" | "next" | "book" | "lab";
export type Piece = {
  id: string;
  kind: PieceKind;
  source: string; // 보고서 제목이나 책 제목
  text: string;
  docId?: number;
  slot?: string; // 활동 요약 칸 (이 기기에서 고친 글로 바꿀 때)
  on: boolean; // 처음에 고를지
};

export const KIND_NAME: Record<PieceKind, string> = {
  motive: "동기",
  did: "내가 한 일",
  numbers: "수치·근거",
  learned: "배운 점",
  next: "후속 탐구",
  book: "독서",
  lab: "실험 일지",
};
/** 처음 늘어놓는 차례: 동기, 과정, 배운 점, 후속 탐구 */
export const KIND_ORDER: PieceKind[] = ["motive", "book", "did", "lab", "numbers", "learned", "next"];
const WEIGHT: Record<PieceKind, number> = { book: 1, next: 2, lab: 2, motive: 3, did: 3, learned: 4, numbers: 4 };

export const LIMITS = [1500, 1000, 500];

const bytesOf = (s: string) => countText(s).bytes;

/* ---------- 말끝을 '~함'으로 ---------- */

const JONG_M = 16; // ㅁ
function addM(ch: string): string {
  const c = ch.charCodeAt(0) - 0xac00;
  if (c < 0 || c > 11171) return ch + "음";
  const jong = c % 28;
  if (jong === 0) return String.fromCharCode(ch.charCodeAt(0) + JONG_M);
  if (jong === 8) return String.fromCharCode(ch.charCodeAt(0) + 2); // ㄹ → ㄻ (만들다 → 만듦)
  return ch + "음";
}
const dropJong = (ch: string) => {
  const c = ch.charCodeAt(0) - 0xac00;
  return String.fromCharCode(0xac00 + c - (c % 28));
};

/** 한 문장의 말끝: 측정했다. → 측정함. 알게 되었다. → 알게 됨. 높다. → 높음. */
export function toHam(s: string): string {
  const m = s.match(/^(.*?)([가-힣]+)(다|요|니다)\.?$/);
  if (!m) return s;
  const fixed: [RegExp, string][] = [
    [/(하였|했|했었|하였었)(다|어요|습니다)\.?$/, "함."],
    [/(되었|됐)(다|어요|습니다)\.?$/, "됨."],
    [/(합니다|해요)\.?$/, "함."],
    [/(됩니다|돼요)\.?$/, "됨."],
    [/(입니다|이에요|예요)\.?$/, "임."],
    [/있어요\.?$/, "있음."],
    [/없어요\.?$/, "없음."],
    [/([가-힣])습니다\.?$/, "$1음."],
    [/는다\.?$/, "음."],
  ];
  for (const [re, to] of fixed) if (re.test(s)) return s.replace(re, to);
  // 갑니다처럼 ㅂ 받침 + 니다, 한다처럼 ㄴ 받침 + 다: 받침을 떼고 ㅁ
  const end = s.match(/([가-힣])니다\.?$/) ?? s.match(/([가-힣])다\.?$/);
  if (!end) return s;
  let ch = end[1];
  const c = ch.charCodeAt(0) - 0xac00;
  const jong = c >= 0 ? c % 28 : -1;
  if (end[0].includes("니")) {
    if (jong !== 17) return s;
    ch = dropJong(ch);
  } else if (jong === 4) ch = dropJong(ch);
  return s.slice(0, s.length - end[0].length) + addM(ch) + ".";
}

/* ---------- 맞추기 ---------- */

const FILLER = /(^|\s)(매우|정말|아주|굉장히|너무|무척|상당히|그리고|그래서|또한|특히)\s+/g;
const sentences = (t: string) =>
  t
    .split(/(?<=[.!?。])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
/** 앞 마디: "~하고, ", "~하며, " 처럼 쉼표로 끝나는 마디. 빼도 문장이 선다 */
const LEAD = /^[^,]*?(?:고|며|면서|으며|여|해|서|는데|지만),\s+/;

type Sent = { text: string; score: number; keep: boolean; out: boolean; piece: number };
export type FitResult = { text: string; bytes: number; raw: number; cut: string[]; over: boolean };

export function fitRecord(pieces: Pick<Piece, "kind" | "text">[], limit: number, opts: { ham?: boolean; career?: string } = {}): FitResult {
  const cw = (opts.career ?? "")
    .split(/[\s,./·]+/)
    .filter((w) => w.length >= 2)
    .map((w) => (w.length >= 3 ? w.slice(0, -1) : w));
  const seen = new Set<string>();
  const ss: Sent[] = [];
  pieces.forEach((p, i) => {
    sentences(p.text).forEach((t, k) => {
      const key = t.replace(/\s/g, "");
      if (seen.has(key)) return;
      seen.add(key);
      let score = WEIGHT[p.kind] + (k === 0 ? 1 : 0);
      if (/\d/.test(t)) score += 2;
      if (cw.some((w) => t.includes(w)) || /진로|전공|학과/.test(t)) score += 2;
      ss.push({ text: opts.ham ? toHam(t) : t, score, keep: false, out: false, piece: i });
    });
  });
  // 조각마다 가장 중요한 문장 하나는 끝까지 지킨다
  const best = new Map<number, Sent>();
  for (const s of ss) if (!best.has(s.piece) || s.score > best.get(s.piece)!.score) best.set(s.piece, s);
  best.forEach((s) => (s.keep = true));
  const join = () =>
    ss
      .filter((s) => !s.out)
      .map((s) => s.text)
      .join(" ");
  const raw = bytesOf(join());
  const cut: string[] = [];
  const over = () => limit > 0 && bytesOf(join()) > limit;
  /** 점수 낮은 것부터, 같으면 넘친 만큼을 가장 짧게 덜어 내는 것 */
  const dropFrom = (list: Sent[]) => {
    const min = Math.min(...list.map((s) => s.score));
    const tier = list.filter((s) => s.score === min);
    const need = bytesOf(join()) - limit;
    const enough = tier.filter((s) => bytesOf(s.text) + 1 >= need).sort((a, b) => a.text.length - b.text.length);
    const s = enough[0] ?? tier.sort((a, b) => b.text.length - a.text.length)[0];
    s.out = true;
    cut.push(s.text);
  };
  // 1) 군말 빼기
  if (over())
    for (const s of ss) {
      const t = s.text.replace(FILLER, "$1");
      if (t !== s.text) {
        cut.push(...[...s.text.matchAll(FILLER)].map((m) => m[2]));
        s.text = t;
      }
    }
  // 2) 덜 중요한 문장
  for (let left = ss.filter((s) => !s.out && !s.keep && s.score <= 3); over() && left.length; left = ss.filter((s) => !s.out && !s.keep && s.score <= 3)) dropFrom(left);
  // 3) 긴 문장의 앞 마디 (숫자 없는 것)
  for (let go = true; over() && go; ) {
    go = false;
    const can = ss.filter((s) => !s.out && LEAD.test(s.text) && !/\d/.test(s.text.match(LEAD)![0])).sort((a, b) => a.score - b.score || b.text.length - a.text.length);
    if (can[0]) {
      const lead = can[0].text.match(LEAD)![0];
      cut.push(lead.replace(/,\s+$/, ""));
      can[0].text = can[0].text.slice(lead.length);
      go = true;
    }
  }
  // 4) 나머지 문장, 지키던 것도
  for (let left = ss.filter((s) => !s.out && !s.keep); over() && left.length; left = ss.filter((s) => !s.out && !s.keep)) dropFrom(left);
  for (let left = ss.filter((s) => !s.out); over() && left.length > 1; left = ss.filter((s) => !s.out)) dropFrom(left);
  let text = join();
  // 5) 그래도 넘으면 글자에서 자른다
  if (limit > 0 && bytesOf(text) > limit) {
    let t = "";
    for (const ch of text) {
      if (bytesOf(t + ch) > limit) break;
      t += ch;
    }
    cut.push(text.slice(t.length));
    text = t.trimEnd();
  }
  return { text, bytes: bytesOf(text), raw, cut, over: limit > 0 && bytesOf(text) > limit };
}

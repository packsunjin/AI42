// 발표 연습 녹음: 말 빠르기와 군말 세기. 화면 없이 도는 셈만 (시험하기 쉽게)

/** 한 번에 알아듣기 좋은 빠르기 (음절/분). 대본 시간(lib/brief secondsOf)이 1초에 5자로 잡으니 300 언저리 */
export const PACE = { slow: 240, fast: 360 };

/** 말한 글의 음절 수: 한글 글자 하나가 한 음절, 숫자와 영문은 글자마다 대충 한 음절 */
export const syllablesOf = (text: string) => (text.match(/[가-힣]/g)?.length ?? 0) + (text.match(/[0-9A-Za-z]/g)?.length ?? 0);

/** 1분에 몇 음절 */
export const paceOf = (syllables: number, seconds: number) => (seconds >= 1 ? Math.round((syllables * 60) / seconds) : 0);

export function paceWord(spm: number): "빨라요" | "느려요" | "알맞아요" {
  return spm > PACE.fast ? "빨라요" : spm < PACE.slow ? "느려요" : "알맞아요";
}

export const FILLERS = ["음", "어", "그", "약간", "뭔가"] as const;
export type Filler = (typeof FILLERS)[number];

const word = (w: string) => w.replace(/[.,!?…~"'“”‘’()\-]/g, "");
const isUm = (w: string) => /^(음+|으+음+|흠+)$/.test(w);
const isUh = (w: string) => /^(어+|에+|아+)$/.test(w);

/**
 * 군말 세기. "그"는 "그 실험"처럼 뒤를 꾸미는 말이 많아서, 이어서 다시 "그"를 하거나(그 그) 끝에 혼자 남거나 다음이 군말일 때만 센다.
 * "약간", "뭔가"는 뒤에 붙은 말(약간의, 뭔가를)까지 센다
 */
export function fillersOf(text: string): Record<Filler, number> {
  const out: Record<Filler, number> = { 음: 0, 어: 0, 그: 0, 약간: 0, 뭔가: 0 };
  const ws = text.split(/\s+/).map(word).filter(Boolean);
  const filler = (w: string | undefined) => w !== undefined && (isUm(w) || isUh(w) || /^그+$/.test(w));
  ws.forEach((w, i) => {
    if (isUm(w)) out.음++;
    else if (isUh(w)) out.어++;
    else if (/^그+$/.test(w)) {
      if (w.length > 1 || i === ws.length - 1 || filler(ws[i + 1])) out.그++;
    } else if (w.startsWith("약간")) out.약간++;
    else if (w.startsWith("뭔가")) out.뭔가++;
  });
  return out;
}

export const fillerCount = (f: Record<Filler, number>) => FILLERS.reduce((n, k) => n + f[k], 0);
/** "음 3, 약간 1" 처럼. 없으면 "" */
export const fillerText = (f: Record<Filler, number>) =>
  FILLERS.filter((k) => f[k])
    .map((k) => `${k} ${f[k]}`)
    .join(", ");

/** 걸린 시간이 목표와 맞는지. 15% 또는 5초 안이면 맞음 */
export function timeWord(spent: number, goal: number): "길어요" | "짧아요" | "맞아요" {
  const room = Math.max(5, goal * 0.15);
  return spent > goal + room ? "길어요" : spent < goal - room ? "짧아요" : "맞아요";
}

/** 한 장 결과. 말을 알아듣지 못하는 브라우저면 said 가 null */
export type PracticeSlide = { id: string; sec: number; goal: number; said: string | null };
export type PracticeRun = { at: number; total: number; goal: number; spm: number | null; fillers: number | null };

export function summarize(list: PracticeSlide[]): PracticeRun {
  const total = Math.round(list.reduce((n, s) => n + s.sec, 0));
  const goal = list.reduce((n, s) => n + s.goal, 0);
  const heard = list.filter((s) => s.said !== null);
  const sec = heard.reduce((n, s) => n + s.sec, 0);
  const said = heard.map((s) => s.said).join(" ");
  const n = syllablesOf(said);
  return {
    at: Date.now(),
    total,
    goal,
    spm: n && sec >= 1 ? paceOf(n, sec) : null,
    fillers: n ? fillerCount(fillersOf(said)) : null,
  };
}

/** 숫자만 이 기기에 남긴다 (녹음과 말한 글은 남기지 않는다). 최근 5번 */
const KEY = (docId: number) => `ai42-practice-${docId}`;
export function pastRuns(docId: number): PracticeRun[] {
  try {
    const v = JSON.parse(globalThis.localStorage?.getItem(KEY(docId)) ?? "[]");
    return Array.isArray(v) ? v.filter((r) => r && typeof r.total === "number") : [];
  } catch {
    return [];
  }
}
export function keepRun(docId: number, run: PracticeRun): PracticeRun[] {
  const all = [run, ...pastRuns(docId)].slice(0, 5);
  try {
    globalThis.localStorage?.setItem(KEY(docId), JSON.stringify(all));
  } catch {}
  return all;
}

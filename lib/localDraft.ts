/*
 * 이 기기 AI(lib/writer.ts)로 초안을 쓸 때의 규칙.
 * 작은 AI라 글 전체를 한 번에 맡기면 같은 줄을 되풀이해서, 칸마다 메모를 맡기고 쓴 문장을 메모와 맞춰 본다.
 * 숫자·영문이 바뀌었거나, 메모의 낱말이 빠졌거나("저은 횟수" → "실험 횟수"), 새 낱말이 많으면
 * 그 문장은 메모를 규칙으로 바꾼 문장(lib/tone.ts)으로 둔다. AI가 바꾼 조사는 되돌린다("시험지로" → "시험지를").
 * 재료가 없는 칸은 지어내지 않고 [무엇을 쓸지]만 적는다.
 */
import { ADV, FORMAL, JOSA, pair, PERSON, verbal, wants } from "./aiJosa";
import { blockLines } from "./blocks";
import { HEADING_STYLE, OURS, sections } from "./docView";
import { jong } from "./josa";
import { toSentence } from "./tone";

export type Style = "da" | "eum"; // ~했다, ~함
/** 칸 하나: 소제목과 줄들(block: 표·사진 줄). keep: 손대지 않을 칸(출처)의 글, top: 작은 제목만 거느린 큰 제목 */
export type Line = { text: string; block: boolean };
export type Part = { head: string; lines: Line[]; keep: string | null; top: boolean };
/** 칸의 메모(표·사진 줄 뺀 글) */
export const memoOf = (p: Part) => p.lines.filter((l) => !l.block).map((l) => l.text).join("\n").trim();
/** 칸에 지금 있는 글 그대로 */
export const textOf = (p: Part) => p.lines.map((l) => l.text).join("\n").trim();

/** 글을 칸으로 나눈다. 출처 칸은 손대지 않고, AI 활용 칸은 뺀다 (lib/request.ts 와 같이) */
export function partsOf(text: string): { lead: string; parts: Part[] } {
  const all = text.split("\n"), secs = sections(text), blocks = blockLines(text);
  const lines = (from: number, to: number) => all.slice(from, to).map((t, k) => ({ text: t.trimEnd(), block: blocks.has(from + k) }));
  if (!secs.length) return { lead: "", parts: [{ head: "", lines: lines(0, all.length), keep: null, top: false }] };
  const styles = [...new Set(secs.map((s) => HEADING_STYLE(s.title)))]; // 먼저 나온 꼴이 큰 제목
  const depth = (t: string) => styles.indexOf(HEADING_STYLE(t));
  const parts = secs.map((s, i) => {
    const end = secs[i + 1]?.line ?? all.length, own = lines(s.line + 1, end);
    const top = !own.some((l) => l.text.trim()) && !!secs[i + 1] && depth(secs[i + 1].title) > depth(s.title);
    return { head: all[s.line].trim(), lines: own, keep: /참고|출처/.test(s.title) ? own.map((l) => l.text).join("\n").trim() : null, top, ours: OURS.test(s.title) };
  });
  return { lead: all.slice(0, secs[0].line).join("\n").trim(), parts: parts.filter((p) => !p.ours).map(({ ours, ...p }) => p) };
}

const SHOTS: Record<Style, { system: string; pairs: [string, string][] }> = {
  da: {
    system: '너는 고등학생의 메모를 보고서 문장으로 다듬는다. 메모의 낱말과 숫자는 그대로 쓰고, 새 내용이나 까닭, 느낌은 더하지 않는다. 빠진 조사를 넣고 말끝은 "~했다"로 맞춘다. 다듬은 문장만 쓴다.',
    pairs: [
      ["소제목: 탐구 방법\n메모: 비커 두 개에 물 온도 다르게 해서 설탕 녹임 ㅎㅎ 녹는 시간 스톱워치로 잼", "비커 두 개에 물 온도를 다르게 해서 설탕을 녹였다. 녹는 시간은 스톱워치로 쟀다."],
      ["소제목: 탐구 결과\n메모: 소금물 2%에서 싹 제일 늦게 틈 평균 5일. 맹물은 3일", "소금물 2%에서 싹이 가장 늦게 텄고, 평균 5일이었다. 맹물은 3일이었다."],
      ["소제목: 느낀 점\n메모: 생각보다 시간 오래 걸림. 다음엔 친구랑 나눠서 하고 싶음", "생각보다 시간이 오래 걸렸다. 다음에는 친구와 나눠서 하고 싶다."],
    ],
  },
  eum: {
    system: '너는 고등학생의 메모를 학교생활기록부에 옮길 문장으로 다듬는다. 메모의 낱말과 숫자는 그대로 쓰고, 새 내용이나 까닭, 느낌은 더하지 않는다. 빠진 조사를 넣고 말끝은 "~함", "~음"으로 맞춘다. 다듬은 문장만 쓴다.',
    pairs: [
      ["소제목: 활동 내용\n메모: 비커 두 개에 물 온도 다르게 해서 설탕 녹여 봄 ㅎㅎ 녹는 시간 스톱워치로 잼", "비커 두 개에 물 온도를 다르게 해서 설탕을 녹여 봄. 녹는 시간을 스톱워치로 잼."],
      ["소제목: 맡은 일\n메모: 나는 설문지 만들기랑 결과 정리 담당 ㅋㅋ", "나는 설문지 만들기와 결과 정리를 담당함."],
      ["소제목: 느낀 점\n메모: 생각보다 시간 오래 걸림. 다음엔 친구랑 나눠서 하고 싶다고 함", "생각보다 시간이 오래 걸림. 다음에는 친구와 나눠서 하고 싶다고 함."],
    ],
  },
};

/** AI에게 보낼 대화: 예시 세 쌍을 주고받은 다음 이 칸의 메모 */
export function messagesFor(style: Style, head: string, memo: string) {
  const s = SHOTS[style];
  return [
    { role: "system" as const, content: s.system },
    ...s.pairs.flatMap(([q, a]) => [{ role: "user" as const, content: q }, { role: "assistant" as const, content: a }]),
    { role: "user" as const, content: `소제목: ${head.replace(/^#{1,3}\s|^\d+[.)]\s*/g, "") || "내용"}\n메모: ${memo}` },
  ];
}

/** 메모를 문장 단위로: ㅋㅋ·이모지도 끊는 자리로 본다 */
const memoSentences = (t: string) =>
  t.replace(/\s*(?:[ㄱ-ㅎㅏ-ㅣ]+|\p{Extended_Pictographic}+)\s*/gu, "\n").split(/(?<=[^\d\s][.!?])\s+|\n+/).map((x) => x.replace(/[\s.!?~…]+$/, "").trim()).filter((x) => /[가-힣]/.test(x));
const aiSentences = (t: string) => t.split(/(?<=[.!?])\s+|\n+/).map((x) => x.trim()).filter((x) => /[가-힣]/.test(x));

/** 메모 한 문장을 규칙으로: 재 봄 → 재 봤다. 기록부(~함)는 말끝을 그대로 둔다 */
export const byRule = (s: string, style: Style) => (style === "eum" || /[\d%A-Za-z]$/.test(s) ? `${s}.` : toSentence(s, "da"));

const bare = (w: string) => w.replace(/[^가-힣0-9A-Za-z]/g, "");
const words = (t: string) => t.split(/\s+/).map(bare).filter(Boolean);
/** 새로 써도 되는 말: 이어 주는 말, 글말 끝 */
const KEEP = /^(그리고|또한|각각|그래서|따라서|하지만|그러나|그런데|때문|때문에|위해|위하여|대해|대하여|통해|통하여|가장|매우|정말|더욱|다음|이는|이를|이것|그것|이때|함께|모두|직접|다시|처음|먼저|정도|했다|하였다|되었다|됐다|있었다|없었다|있다|없다|한다|된다|이다|였다|이었다|하고|하여|보았다|봤다|두었다|뒀다|주었다|줬다)$/;
const SAME: Record<string, string> = { 제일: "가장", 엄청: "매우", 진짜: "정말", 근데: "그런데" };
const nb = (ch: string) => Math.floor((ch.charCodeAt(0) - 0xac00) / 28); // 받침 뺀 글자: 잼 = 쟀
const first = (ch: string) => Math.floor((ch.charCodeAt(0) - 0xac00) / 588); // 첫소리: 봄 = 봤, 둠 = 뒀
/** 메모 낱말 m이 AI 낱말 a로 남았는지: 콩나물 = 콩나물이, 썩음 = 썩었다, 제일 = 가장, 키 ≠ 관찰 */
const like = (m: string, a: string) =>
  SAME[m] ? a.startsWith(SAME[m]) : m.length >= 3 ? a.startsWith(m.slice(0, 2)) : m.length === 2 ? a.length > 1 && (a[0] === m[0] || nb(a) === nb(m)) : first(a) === first(m);
/** 뜻을 지닌 낱말 (조사는 붙은 채로 둔다. like 가 앞쪽만 본다). 한 글자는 셈 말, 어찌씨 말고 (키, 잼, 흙) */
const content = (ws: string[]) => ws.filter((w) => /^[가-힣]/.test(w) && !ADV.test(w) && !/^(두|세|네|번|개|명|씩|것|거|수|등|때|좀|덜|또|꼭|딱|늘|참)$/.test(w));
const nums = (t: string) => [...t.matchAll(/\d+(?:\.\d+)?/g)].map((m) => m[0]).sort().join(",");
const latin = (t: string) => [...t.matchAll(/[A-Za-z]+/g)].map((m) => m[0].toLowerCase()).sort().join(",");

/** 말끝이 맞는지: ~다, 기록부는 ~함·~음 (받침 ㅁ, ㄻ) */
const ends = (a: string, style: Style) => (style === "da" ? /다[.!]?$/.test(a) : [10, 16].includes(jong(a.replace(/[.!]+$/, "").at(-1))));

/** AI 문장 a를 메모 문장 m 대신 써도 되는지 */
function trusted(m: string, a: string, style: Style) {
  if (nums(m) !== nums(a) || latin(m) !== latin(a)) return false;
  if (!ends(a, style)) return false;
  const mr = words(m), ar = words(a), mw = content(mr);
  if (mw.some((w) => !m.includes(`${w[0]} ${w[1]}`) && a.includes(`${w[0]} ${w[1]}`))) return false; // 메모 낱말을 쪼갰다: 잔반 → 잔 반
  if (/(?<![자다라려])(니|며|면|서) (했다|한다|함|됨)[.!]?$/.test(a)) return false; // 말이 안 되는 끝: 만드니 했다
  const kept = mw.filter((w) => ar.some((x) => like(w, x))).length;
  const added = content(ar).filter((x) => !KEEP.test(x) && !mr.some((w) => like(w, x) || like(x, w))).length;
  return kept >= Math.ceil(mw.length * 0.8) && added <= 1 + Math.floor(mw.length / 6) && a.length <= m.length * 2.2 + 20;
}

/**
 * 조사 살피기. 메모의 조사를 바꿨으면 뜻이 바뀐 것이라 문장을 버린다(시험지로 확인함 → 시험지를 확인함).
 * 뺀 조사는 되살리고, 풀이말과 안 맞게 붙인 조사는 뗀다: 음식을 많이 버려지는 → 음식 많이 버려지는, 빛이 많이 받은 → 빛 많이 받은
 */
function fixJosa(memo: string, ai: string): string | null {
  const m = memo.split(/\s+/).map((y) => y.replace(/[.,!?]+$/, "")), a = ai.split(/\s+/), out: string[] = [];
  for (const [i, x] of a.entries()) {
    const tail = x.match(/[.,!?]*$/)![0], w = x.slice(0, x.length - tail.length);
    let put = x;
    for (const y of m) {
      const p = pair(y, w);
      if (!p || p[1] === p[2] || !/[가-힣]$/.test(p[0])) continue;
      const [b, was, now] = p;
      if (was && now && !FORMAL[was]?.test(now)) return null;
      if (was && !now && !/^(이|가|을|를|은|는|의)$/.test(was) && !/^(및|그리고)$/.test(bare(a[i + 1] ?? ""))) return null; // 시험지로 → 시험지: 뜻이 바뀐다
      else if (!was && /^(이|가|을|를)$/.test(now)) {
        let k = i + 1;
        if (k < a.length - 1 && ADV.test(bare(a[k]))) k++;
        const next = bare(a[k] ?? ""), want = k === a.length - 1 || verbal(next) ? wants(next) : "";
        if (/^(을|를)$/.test(now) ? want === "이" : want === "을" && !PERSON.test(b)) put = b + tail;
      }
      break;
    }
    out.push(put);
  }
  return out.join(" ");
}

/** AI 말에서 문장만: "소제목:", "메모:" 따라 쓴 줄, 굵은 글씨, 숫자와 조사 사이 띄어쓰기(2 주 → 2주, pH 를 → pH를) */
function tidy(ai: string, memo: string) {
  const t = ai.replace(/\*\*/g, "").split("\n").filter((l) => !/^\s*(소제목|메모)\s*:/.test(l)).join("\n").replace(/^[\s\S]*문장\s*:/, "");
  return t
    .replace(/[ㄱ-ㅎㅏ-ㅣ]+|\p{Extended_Pictographic}/gu, "")
    .replace(/([\dA-Za-z%℃])\s+([가-힣]+)/g, (all, x: string, w: string) => (JOSA.test(w) || /^(이었|였|이다|이며|이고|이라|이므로)/.test(w) || memo.includes(x + w[0]) ? x + w : all))
    .replace(/[ \t]+/g, " ")
    .trim();
}

/** 칸 하나: AI가 쓴 글을 메모와 맞춰 보고, 못 믿을 문장은 규칙으로 바꾼 메모 문장으로 */
export function checkPart(memo: string, ai: string, style: Style): { text: string; ai: number; of: number } {
  const ms = memoSentences(memo), as = aiSentences(tidy(ai, memo));
  if (!ms.length) return { text: "", ai: 0, of: 0 };
  const twice = new Set(as).size < as.length;
  if (as.length === ms.length && !twice) {
    const out = ms.map((m, i) => (trusted(m, as[i], style) ? fixJosa(m, as[i]) : null));
    return { text: out.map((x, i) => x ?? byRule(ms[i], style)).join(" "), ai: out.filter(Boolean).length, of: ms.length };
  }
  const all = as.join(" "), whole = ms.join(". ");
  const ok = !twice && as.length > 0 && as.every((a) => ends(a, style)) && trusted(whole, all, style);
  const fixed = ok ? fixJosa(whole, all) : null;
  return fixed ? { text: fixed, ai: ms.length, of: ms.length } : { text: ms.map((m) => byRule(m, style)).join(" "), ai: 0, of: ms.length };
}

/** 재료가 없는 칸에 넣을 자리. 큰 제목, 표·사진만 있는 칸은 그대로 */
export const hole = (p: Part) => (p.top || p.lines.some((l) => l.text.trim()) ? textOf(p) : `[${p.head.replace(/^#{1,3}\s|^\(?\d{1,2}[.)]\s*|^[가-하][.)]\s*|^[■□●◆▶※①-⑳]\s*|\(.*\)$/g, "").trim() || "이 칸"}에 쓸 내용]`);

/** 칸의 줄을 AI에 맡길 덩어리로: 이어진 글 줄은 400자쯤씩 묶고, 표·사진·목록 줄과 빈 줄은 그대로 둔다 */
export function piecesOf(lines: Line[]): { text: string; ai: boolean }[] {
  const out: { text: string; ai: boolean }[] = [];
  for (const { text, block } of lines) {
    const l = text.trim(), last = out.at(-1);
    const keep = block || !l || /^([-•*·]|\d{1,2}[.)]|[①-⑳])\s*/.test(l) || !/[가-힣]/.test(l);
    if (!keep && last?.ai && last.text.length + l.length < 400) last.text += " " + l;
    else out.push({ text: keep ? text : l, ai: !keep });
  }
  return out;
}

/** 칸마다 쓴 글을 다시 한 글로 */
export function assemble(lead: string, parts: Part[], bodies: string[]) {
  return [lead, ...parts.map((p, i) => [p.head, (bodies[i] ?? "").trim()].filter(Boolean).join("\n"))].filter(Boolean).join("\n\n");
}

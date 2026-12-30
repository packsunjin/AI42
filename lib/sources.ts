// 출처 확인 (화면과 서버가 같이 쓴다). 문서에서 주소·DOI와 "참고 자료" 칸의 줄을 찾고, 실제 제목과 맞는지 본다.
// 주소를 정말 열어 보는 것은 서버(lib/sourceCheck.ts)가 한다.
import { blockLines } from "./blocks";
import { HEADING_STYLE, headingLines, OURS } from "./docView";

export type Status =
  | "ok" | "open" | "differ" | "locked" | "down" | "gone" | "nosite" | "nodoi" | "inside" // 서버가 열어 보고
  | "ai" | "bare" | "book" | "thin"; // 열 주소가 없어서 글만 보고
export type Source = { key: string; line: number; text: string; url?: string; doi?: string; status?: Status };
export type Checked = { key: string; status: Status; title?: string; why?: string; year?: number; authors?: string[]; journal?: string; site?: string };

/** [이름, 할 일, 0 괜찮음 | 1 직접 볼 것 | 2 고칠 것] */
export const SAY: Record<Status, [string, string, 0 | 1 | 2]> = {
  ok: ["열려요. 제목도 맞아요", "", 0],
  open: ["열려요", "적은 내용이 이 페이지에 정말 있는지 열어 보세요.", 0],
  differ: ["열리지만 제목이 달라요", "적은 것과 실제 페이지가 맞는지 열어 보세요. 다르면 실제 제목으로 고치세요.", 1],
  locked: ["사이트가 자동 확인을 막아요", "직접 열어 보세요.", 1],
  down: ["사이트가 답하지 않아요", "잠시 뒤 다시 확인하거나 직접 열어 보세요.", 1],
  gone: ["없는 페이지예요", "AI가 지어낸 주소일 수 있어요. 원래 글을 찾아 주소를 바꾸거나 이 출처를 빼세요.", 2],
  nosite: ["그런 사이트가 없어요", "주소를 잘못 적었거나 AI가 지어낸 주소일 수 있어요.", 2],
  nodoi: ["없는 DOI예요", "이 번호로 등록된 글이 없어요. AI가 지어낸 논문일 수 있어요.", 2],
  inside: ["열어 보지 않는 주소예요", "학교나 집 안에서만 열리는 주소는 확인하지 않아요.", 1],
  ai: ["AI는 출처가 못 돼요", "AI가 알려 준 원래 글을 찾아 그 글을 적으세요. 못 찾으면 그 내용을 빼세요.", 2],
  bare: ["어떤 글인지 몰라요", "사이트 이름만으로는 찾을 수 없어요. 글 제목과 주소를 적으세요.", 1],
  book: ["주소 없는 책이나 글", "열어 볼 수는 없어요. 도서관 검색으로 정말 있는지 확인하세요.", 0],
  thin: ["찾아볼 수 없게 적었어요", "누가 쓴 무엇인지, 어디서 언제 나왔는지 적으세요.", 1],
};

const URL_RE = /https?:\/\/[^\s<>"'「」『』\[\]{}|\\^`]+|\bwww\.[a-z0-9-]+(?:\.[a-z0-9-]+)+[^\s<>"'「」『』\[\]{}|\\^`]*/gi;
const DOI_RE = /\b10\.\d{4,9}\/[^\s<>"'「」『』]+/g;
const HEAD = /참고|출처|인용|reference|bibliograph/i;
const AI_SITE = /^(chatgpt\.com|chat\.openai\.com|claude\.ai|gemini\.google\.com|wrtn\.ai|perplexity\.ai|copilot\.microsoft\.com)$/;
const AI_NAME = /챗 ?gpt|챗 ?지피티|chat ?gpt|지피티|클로드|claude|제미나이|gemini|뤼튼|wrtn|퍼플렉시티|perplexity|코파일럿|copilot|(^|[\s(])ai\s*(답변|대답|검색|채팅|에게)/i;
const BARE = /^(네이버|구글|다음|유튜브|인터넷|나무위키|위키백과|위키피디아|논문|뉴스|기사|책|교과서|블로그|카페|사이트|누리집|상식|수업|google|naver|youtube|wikipedia)$/i;

/** 주소 끝에 붙은 문장 부호, 짝 없는 괄호, 사이트 이름에 붙은 한글("naver.com에서")을 뗀다 */
function trim(s: string): string {
  s = s.replace(/[.,;:!?。、'"’”」』〉》]+$/, "");
  while (s.endsWith(")") && (s.match(/\(/g)?.length ?? 0) < (s.match(/\)/g)?.length ?? 0)) s = s.slice(0, -1).replace(/[.,;:!?]+$/, "");
  const m = s.match(/^(https?:\/\/)?([^/?#]*)/i)!;
  const k = m[2].search(/[가-힣]/);
  if (k > 0) return s.slice(0, (m[1]?.length ?? 0) + k);
  return s.replace(/(?<=[A-Za-z0-9/])(에서|에|을|를|이|가|은|는|의|으로|로|와|과|도|만|까지|부터|이라고|라고)$/, "");
}

/** 한 줄에 있는 주소와 DOI. doi.org 주소는 DOI로 */
function addrsOf(line: string): { url?: string; doi?: string }[] {
  const out: { url?: string; doi?: string }[] = [];
  for (const m of line.matchAll(URL_RE)) {
    const url = trim(m[0].startsWith("www.") ? "https://" + m[0] : m[0]);
    const d = url.match(/^https?:\/\/(?:dx\.)?doi\.org\/(10\.\d{4,9}\/.+)$/i);
    if (d) out.push({ doi: trim(decodeURIComponent(d[1])) });
    else if (/^https?:\/\/[^/?#]+\.[^/?#]+/.test(url)) out.push({ url });
  }
  const rest = line.replace(URL_RE, " ");
  for (const m of rest.matchAll(DOI_RE)) out.push({ doi: trim(m[0]) });
  return out;
}

const host = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; } };
const words = (line: string) => line.replace(URL_RE, " ").replace(DOI_RE, " ").replace(/^\s*(\[\d+\]|\d{1,2}[.)]|[-*•·]|[①-⑳])\s*/, "").trim();

/** 주소가 없는 줄은 글만 보고 가른다 */
function noteOf(text: string): Status {
  const t = words(text).replace(/^(출처|참고)\s*[:：]\s*/, "").replace(/[.\s]+$/, "");
  if (AI_NAME.test(t)) return "ai";
  if (BARE.test(t.replace(/\s*(에서|에|검색|찾아봄|찾음|참고)$/, ""))) return "bare";
  return /(19|20)\d\d/.test(t) && t.split(/[,，.·『』「」《》<>]/).filter((x) => x.trim()).length >= 3 ? "book" : "thin";
}

/**
 * 문서의 출처들. 주소와 DOI는 어느 칸에 있든 찾고, "참고 자료" 칸은 주소가 없는 줄도 하나의 출처로 센다.
 * "AI 활용 내역" 칸과 표·사진은 안 본다. status 는 열어 보지 않고 정할 수 있는 것만 (AI, 주소 없음)
 */
export function sourcesOf(text: string): Source[] {
  const heads = headingLines(text);
  const skip = blockLines(text);
  const out: Source[] = [];
  const seen = new Set<string>();
  let refs: string | null = null; // 참고 자료 칸 소제목의 모양 (같은 모양의 다음 소제목까지가 그 칸)
  let ours = false;
  text.split("\n").forEach((raw, i) => {
    if (heads.has(i)) {
      const st = HEADING_STYLE(raw);
      ours = OURS.test(raw);
      if (refs !== null && st !== refs && st !== "양식" && !ours) return; // 참고 자료 안의 작은 제목 ("[책]")
      refs = HEAD.test(raw) && !ours ? st : null;
      return;
    }
    const line = raw.trim();
    if (!line || ours || skip.has(i)) return;
    const found = addrsOf(line);
    for (const f of found) {
      const key = f.doi ? "doi:" + f.doi.toLowerCase() : f.url!;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ key, line: i, text: line, ...f, status: f.url && AI_SITE.test(host(f.url)) ? "ai" : undefined });
    }
    // "[책]", "인터넷 자료:" 같은 갈래 이름은 출처가 아니다
    if (refs !== null && !found.length && !/^[\[<(【].{1,12}[\]>)】]$|[:：]$/.test(line)) out.push({ key: "line:" + i, line: i, text: line, status: noteOf(line) });
  });
  return out;
}

const JOSA = /(에서|으로|이나|에게|까지|부터|처럼|보다|에|의|을|를|이|가|은|는|와|과|로|도|만)$/;
const flat = (s: string) => s.toLowerCase().replace(/[^가-힣a-z0-9]/g, "");

/** 적은 줄이 실제 제목과 맞나: 제목 낱말의 절반 넘게(또는 세 개 넘게) 줄에 있으면 맞다. 줄에 비교할 글이 없으면 null */
export function titleFits(line: string, title: string): boolean | null {
  const mine = flat(words(line));
  if (mine.length < 4) return null;
  const ws = [...new Set((title.toLowerCase().match(/[가-힣]{2,}|[a-z0-9]{3,}/g) ?? []).map((w) => (/[가-힣]{3,}$/.test(w) ? w.replace(JOSA, "") : w)))]
    .filter((w) => w.length >= 2 && !/^(the|and|for|with|from)$/.test(w));
  if (!ws.length) return null;
  const hit = ws.filter((w) => mine.includes(w)).length;
  return hit / ws.length >= 0.5 || hit >= 3;
}

/** 줄에 적은 해(2019 …): DOI의 실제 발행 연도와 견준다 */
export const yearsIn = (line: string) => (words(line).match(/(?<!\d)(19|20)\d\d(?!\d)/g) ?? []).map(Number);

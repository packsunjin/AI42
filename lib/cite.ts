// 참고문헌 정리 (화면과 서버가 같이 쓴다. 순수 함수). 붙여 넣은 주소, DOI, "저자, 제목, 연도" 줄을 한 모양으로.
//   학교: 저자(연도). 제목. 출처. 주소
//   APA:  Author, A. (2023). Title. Source. https://doi.org/…
// 주소에서 찾아온 제목·저자·연도(lib/sourceCheck.ts)가 있으면 그것을 먼저 쓰고, 없으면 학생이 적은 것을 쓴다.

export type CiteStyle = "school" | "apa";
export type Ref = { authors: string[]; year: string; title: string; source: string; url: string; doi: string; seen: string; raw: string; ai?: boolean; key?: string };
/** 주소에서 찾아온 것 (lib/sources.ts Checked 의 일부) */
export type Meta = { title?: string; year?: number; authors?: string[]; journal?: string; site?: string };

const URL_RE = /https?:\/\/[^\s<>"'「」『』\[\]{}|\\^`]+|\bwww\.[a-z0-9-]+(?:\.[a-z0-9-]+)+[^\s<>"'「」『』\[\]{}|\\^`]*/i;
const DOI_RE = /\b(10\.\d{4,9}\/[^\s<>"'「」『』]+)/;
const AI = /챗 ?gpt|챗 ?지피티|chat ?gpt|지피티|클로드|claude|제미나이|gemini|뤼튼|wrtn|퍼플렉시티|perplexity|코파일럿|copilot/i;
const YEAR = /(?<!\d)((?:19|20)\d\d)(?:[.\-/년]\s*\d{1,2}(?:[.\-/월]\s*\d{1,2}일?)?)?\.?(?!\d)/;
const SEEN = /\(?\s*(?:검색일|본 날짜|본 날|접속일|확인일|열람일)\s*[:：]?\s*([\d.\-/ 년월일]+?)\.?\s*\)?\s*$|\(?\s*(\d{4}\s*[.\-/년]\s*\d{1,2}\s*[.\-/월]\s*\d{1,2}일?)\.?\s*(?:확인|접속|검색|열람)\s*\)?\s*$/;
/** 본 날 "2024-03-05", "2024년 3월 5일" → "2024. 3. 5" */
export function dayOf(s: string): string {
  const m = s.match(/((?:19|20)\d\d)\D+(\d{1,2})\D+(\d{1,2})/);
  return m ? `${m[1]}. ${Number(m[2])}. ${Number(m[3])}` : s.replace(/\s/g, "").replace(/[-/]/g, ".").replace(/\.$/, "");
}
/** 붙여 넣은 주소에서 추적용 꼬리(utm_…, fbclid …)와 #뒤를 뗀다 */
export function cleanUrl(url: string): string {
  try {
    const u = new URL(url);
    for (const k of [...u.searchParams.keys()]) if (/^(utm_|fbclid$|gclid$|igshid$|si$|ref_src$)/i.test(k)) u.searchParams.delete(k);
    u.hash = "";
    return u.toString().replace(/\?$/, "");
  } catch {
    return url;
  }
}
/** 같은 글인지 볼 때: http/https, www., m.(모바일), 끝의 / 는 같은 것으로 */
const sameUrl = (url: string) => url.toLowerCase().replace(/^https?:\/\//, "").replace(/^(www|m|mobile)\./, "").replace(/\/+$/, "");

const tidy = (s: string) => s.replace(/\s+/g, " ").replace(/^[\s,.;:·]+|[\s,;:·]+$/g, "").replace(/\.$/, "").trim();
const cut = (s: string) => s.replace(/[.,;:!?。、'"’”」』〉》)]+$/, "");
/** 줄 앞의 번호·글머리표·"출처:" */
const bare = (l: string) => l.replace(/^\s*(\[\d+\]|\d{1,2}[.)]|[-*•·]|[①-⑳])\s*/, "").replace(/^(출처|참고|참고 문헌|참고 자료)\s*[:：]\s*/, "").trim();
/** 이름 같은 낱말: 한글 2~4자, 또는 영어 이름 (이름 뒤 "외", "et al." 은 뗀다) */
const nameLike = (s: string) => /^[가-힣]{2,4}(\s*외)?$/.test(s) || /^[A-Z][a-z'-]+(,?\s+[A-Z][a-z.'-]*\.?)*(\s+et al\.?)?$/.test(s) || /^[A-Z][a-z'-]+,\s*[A-Z]\.(\s*[A-Z]\.)*$/.test(s);
const orgLike = (s: string) => s.length <= 20 && /(부|청|원|회|소|단|처|학회|협회|재단|연구소|대학교|뉴스|신문|일보|방송|위원회|센터|박물관|도서관|공사|공단|기구)$/.test(s);

/** 한 줄 → 출처 하나. 빈 줄이나 갈래 이름("[책]")이면 null */
export function parseRef(line: string): Ref | null {
  let t = bare(line);
  if (!t || /^[\[<(【].{1,12}[\]>)】]$|[:：]$/.test(t)) return null;
  const r: Ref = { authors: [], year: "", title: "", source: "", url: "", doi: "", seen: "", raw: line.trim() };
  if (AI.test(t)) r.ai = true;
  const seen = t.match(SEEN);
  if (seen) (r.seen = dayOf(seen[1] ?? seen[2]), (t = t.slice(0, seen.index).trim()));
  const u = t.match(URL_RE);
  if (u) {
    let url = cut(u[0].startsWith("www.") ? "https://" + u[0] : u[0]);
    const d = url.match(/^https?:\/\/(?:dx\.)?doi\.org\/(10\.\d{4,9}\/.+)$/i);
    if (d) r.doi = cut(decodeURIComponent(d[1]));
    else r.url = cleanUrl(url);
    t = (t.slice(0, u.index) + " " + t.slice(u.index! + u[0].length)).trim();
  }
  const d = !r.doi && t.match(DOI_RE);
  if (d) (r.doi = cut(d[1])), (t = t.replace(d[0], " ").replace(/\bdoi\s*[:：]?\s*$/i, "").trim());
  t = t.replace(/(?:https?:\/\/)?(?:dx\.)?doi\.org\/?/gi, " ").replace(/\bdoi\s*[:：]?\s*$/i, "").trim();
  // 이미 학교 모양: 저자(연도). 제목. 출처
  const done = t.match(/^(.+?)\s*\(\s*((?:19|20)\d\d|연도 미상|n\.d\.)\s*\)\s*\.?\s*(.*)$/);
  const who = done && splitNames(done[1]);
  if (done && who && who.length && who.every((n) => nameLike(n) || orgLike(n))) {
    r.authors = who;
    r.year = /\d/.test(done[2]) ? done[2] : "";
    const rest = done[3].split(/\.\s+|\.$/).map(tidy).filter(Boolean);
    r.title = rest[0] ?? "";
    r.source = rest.slice(1).join(". ");
    return r;
  }
  if (done) {
    r.title = tidy(done[1].replace(/[《》『』「」"“”]/g, ""));
    r.year = /\d/.test(done[2]) ? done[2] : "";
    r.source = done[3].split(/\.\s+|\.$/).map(tidy).filter(Boolean).join(". ");
    return r;
  }
  const y = t.match(YEAR);
  if (y) (r.year = y[1]), (t = (t.slice(0, y.index) + " " + t.slice(y.index! + y[0].length)).trim());
  t = t.replace(/\(\s*\)|《\s*》/g, " ");
  const parts = t.split(/\s*[,，]\s*|\s*\.\s+|\s+[-–—|]\s+|\s*\/\s+/).map((p) => tidy(p.replace(/[《》『』「」<>"“”]/g, ""))).filter(Boolean);
  const group = (p = "") => (/[·&]/.test(p) && p.split(/\s*[·&]\s*/).every(nameLike) ? splitNames(p) : null);
  if (parts.length > 1 && group(parts[0])) (r.authors = group(parts[0])!), parts.shift();
  else if (parts.length && (nameLike(parts[0]) || (parts.length > 1 && orgLike(parts[0])))) {
    r.authors = [parts.shift()!];
    while (parts.length > 1 && nameLike(parts[0])) r.authors.push(parts.shift()!);
  }
  r.title = parts.shift() ?? "";
  r.source = parts.join(". ");
  return r;
}

const splitNames = (s: string) => s.split(/\s*[,，·&]\s*|\s+(?:and|그리고)\s+/).map(tidy).filter(Boolean);

/** 주소에서 찾아온 것을 덧댄다. 찾아온 제목·연도가 있으면 그쪽이 맞다 */
export function withMeta(r: Ref, m?: Meta): Ref {
  if (!m) return r;
  return {
    ...r,
    title: m.title?.trim() || r.title,
    year: m.year ? String(m.year) : r.year,
    authors: r.authors.length ? r.authors : (m.authors ?? []).filter(Boolean).slice(0, 20),
    source: r.source || m.journal || m.site || "",
  };
}

/** 사이트 이름: 주소의 이름 (www. 빼고) */
export const siteOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^(www|m)\./, "");
  } catch {
    return "";
  }
};
const link = (r: Ref) => (r.doi ? `https://doi.org/${r.doi}` : r.url);
const end = (s: string) => (/[.?!]$/.test(s) ? s : s + ".");

/** 영어 이름 "Minsu Kim" → "Kim, M." (이미 "Kim, M." 이면 그대로). 한글 이름은 그대로 */
function apaName(n: string): string {
  if (/[가-힣]/.test(n) || /,/.test(n) || !/\s/.test(n)) return n.replace(/\s*외$/, "");
  const w = n.replace(/\s+et al\.?$/, "").split(/\s+/);
  const last = w.pop()!;
  return `${last}, ${w.map((x) => x[0].toUpperCase() + ".").join(" ")}`;
}

/** 출처 하나를 고른 모양의 한 줄로 */
export function formatRef(r: Ref, style: CiteStyle): string {
  const url = link(r);
  const source = r.source || (r.url && !r.title ? "" : r.url ? siteOf(r.url) : "");
  const title = r.title || (url ? siteOf(url) : "");
  if (style === "apa") {
    const names = r.authors.map(apaName);
    const who = names.length <= 1 ? (names[0] ?? "") : names.length === 2 ? `${names[0]}${names[0].includes(",") ? "," : ""} & ${names[1]}` : `${names.slice(0, -1).join(", ")}, & ${names[names.length - 1]}`;
    const year = `(${r.year || "n.d."}).`;
    const head = who ? `${/[가-힣]$/.test(who) ? who : end(who)} ${year} ${end(title)}` : `${end(title)} ${year}`;
    return [head, source && source !== title ? end(source) : "", url].filter(Boolean).join(" ");
  }
  const who = r.authors.length > 3 ? `${r.authors[0].replace(/\s*외$/, "")} 외` : r.authors.join(", ");
  const year = `(${r.year || "연도 미상"})`;
  const head = who ? `${who}${year}. ${end(title)}` : `${end(title).replace(/\.$/, "")}${year}.`;
  const seen = r.seen && r.url ? ` (${r.seen.replace(/\.$/, "")}. 확인)` : "";
  return [head, source && source !== title ? end(source) : "", url ? url + seen : ""].filter(Boolean).join(" ");
}

/** 학생이 채울 수 있는 칸 */
export type Hole = "authors" | "year" | "title" | "seen";
export const HOLE: Record<Hole, string> = { authors: "저자나 펴낸 곳", year: "연도", title: "제목", seen: "본 날" };
/** 빈 칸: 제목, 저자(펴낸 곳), 연도, 인터넷 글이면 본 날(학교 모양만) */
export function holesOf(r: Ref, style: CiteStyle = "school"): Hole[] {
  if (r.ai) return [];
  const out: Hole[] = [];
  if (!r.authors.length && !r.source) out.push("authors");
  if (!r.year) out.push("year");
  if (!r.title) out.push("title");
  if (style === "school" && r.url && !r.seen) out.push("seen");
  return out;
}
/** 빠진 것 (학생에게 보여 준다) */
export function missingOf(r: Ref, style: CiteStyle = "school"): string[] {
  return r.ai ? ["AI는 출처가 못 돼요"] : holesOf(r, style).map((h) => HOLE[h]);
}
/** 학생이 채운 칸을 덧댄다 */
export function withFill(r: Ref, f?: Partial<Record<Hole, string>>): Ref {
  if (!f) return r;
  const v = (k: Hole) => f[k]?.trim() ?? "";
  return {
    ...r,
    authors: v("authors") ? splitNames(v("authors")) : r.authors,
    year: v("year").match(/(?:19|20)\d\d/)?.[0] ?? r.year,
    title: v("title") || r.title,
    seen: v("seen") ? dayOf(v("seen")) : r.seen,
  };
}
/** 둘이 같은 글이면 하나로 합친다 (빈 칸은 다른 쪽에서) */
const merge = (a: Ref, b: Ref): Ref => ({
  ...a,
  authors: a.authors.length ? a.authors : b.authors,
  year: a.year || b.year,
  title: a.title || b.title,
  source: a.source || b.source,
  url: a.url || b.url,
  doi: a.doi || b.doi,
  seen: a.seen || b.seen,
});
const titleKey = (r: Ref) => r.title.toLowerCase().replace(/[^가-힣a-z0-9]/g, "");

const sortKey = (r: Ref) => (r.authors[0] ?? r.title).replace(/^[^가-힣A-Za-z0-9]+/, "");

/**
 * 여러 줄 → 정리한 줄들. 같은 주소(http/https, www., m. 은 같은 것)·같은 제목은 하나로 합치고, 저자(없으면 제목) 가나다·ABC 순.
 * AI를 적은 줄은 lines 에서 뺀다. dup: 합친 줄 수. fill: 학생이 채운 칸 (열쇠는 refKey)
 */
export function formatRefs(text: string, style: CiteStyle, meta: Record<string, Meta> = {}, fill: Record<string, Partial<Record<Hole, string>>> = {}): { refs: Ref[]; lines: string[]; dup: number } {
  const refs: Ref[] = [];
  const at = new Map<string, number>();
  let dup = 0;
  for (const l of text.split("\n")) {
    const p = parseRef(l);
    if (!p) continue;
    const k = refKey(p);
    const r = { ...withFill(withMeta(p, meta[k]), fill[k]), key: k };
    const t = titleKey(r).length >= 6 && !r.ai ? titleKey(r) : "";
    // 같은 열쇠, 또는 같은 제목(연도가 같거나 한쪽이 비었으면)
    let i = at.get(k);
    if (i === undefined && t) i = refs.findIndex((x) => !x.ai && titleKey(x) === t && (!x.year || !r.year || x.year === r.year));
    if (i !== undefined && i >= 0) (refs[i] = merge(refs[i], r)), dup++;
    else refs.push(r), (i = refs.length - 1);
    at.set(k, i);
  }
  refs.sort((a, b) => sortKey(a).localeCompare(sortKey(b), "ko"));
  return { refs, lines: refs.filter((r) => !r.ai).map((r) => formatRef(r, style)), dup };
}

/** 주소로 찾을 때, 채운 칸을 붙일 때의 열쇠: DOI면 "doi:…", 주소면 주소, 아니면 줄 */
export const refKey = (r: Ref) => (r.doi ? "doi:" + r.doi.toLowerCase() : r.url ? sameUrl(r.url) : "line:" + r.raw);

/** 문서에서 참고 칸: [소제목 줄, 칸 안 첫 줄, 칸 끝(안 포함)]. 없으면 null */
export function refsRange(lines: string[], heads: number[]): [number, number, number] | null {
  // 소제목 모양이 아니어도 "참고문헌:", "출처", "References" 한 줄이면 칸 이름으로 본다
  const plain = lines.flatMap((l, n) => (/^\s*(?:#{1,3}\s*)?[\[【<]?\s*(참고\s*(?:자료|문헌)|출처|references?|bibliography)\s*[\]】>]?\s*[:：]?\s*$/i.test(l) ? [n] : []));
  const sorted = [...new Set([...heads, ...plain])].sort((a, b) => a - b);
  const i = sorted.findIndex((h) => /참고|출처|reference|bibliograph/i.test(lines[h]) && !/AI 활용/.test(lines[h]));
  if (i < 0) return null;
  const h = sorted[i];
  let to = sorted[i + 1] ?? lines.length;
  while (to > h + 1 && !lines[to - 1].trim()) to--;
  return [h, h + 1, to];
}

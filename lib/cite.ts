// 참고문헌 정리 (화면과 서버가 같이 쓴다. 순수 함수). 붙여 넣은 주소, DOI, "저자, 제목, 연도" 줄을 한 모양으로.
//   학교: 저자(연도). 제목. 출처. 주소
//   APA:  Author, A. (2023). Title. Source. https://doi.org/…
// 주소에서 찾아온 제목·저자·연도(lib/sourceCheck.ts)가 있으면 그것을 먼저 쓰고, 없으면 학생이 적은 것을 쓴다.

export type CiteStyle = "school" | "apa";
export type Ref = { authors: string[]; year: string; title: string; source: string; url: string; doi: string; seen: string; raw: string; ai?: boolean };
/** 주소에서 찾아온 것 (lib/sources.ts Checked 의 일부) */
export type Meta = { title?: string; year?: number; authors?: string[]; journal?: string; site?: string };

const URL_RE = /https?:\/\/[^\s<>"'「」『』\[\]{}|\\^`]+|\bwww\.[a-z0-9-]+(?:\.[a-z0-9-]+)+[^\s<>"'「」『』\[\]{}|\\^`]*/i;
const DOI_RE = /\b(10\.\d{4,9}\/[^\s<>"'「」『』]+)/;
const AI = /챗 ?gpt|챗 ?지피티|chat ?gpt|지피티|클로드|claude|제미나이|gemini|뤼튼|wrtn|퍼플렉시티|perplexity|코파일럿|copilot/i;
const YEAR = /(?<!\d)((?:19|20)\d\d)(?:[.\-/년]\s*\d{1,2}(?:[.\-/월]\s*\d{1,2}일?)?)?\.?(?!\d)/;
const SEEN = /\(?\s*(?:검색일|본 날짜|접속일|확인일|열람일)\s*[:：]?\s*([\d.\-/ ]+?)\.?\s*\)?\s*$|\(\s*([\d]{4}[.\-/]\s*\d{1,2}[.\-/]\s*\d{1,2})\.?\s*(?:확인|접속|검색)\s*\)\s*$/;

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
  if (seen) (r.seen = tidy((seen[1] ?? seen[2]).replace(/\s/g, "")).replace(/[-/]/g, "."), (t = t.slice(0, seen.index).trim()));
  const u = t.match(URL_RE);
  if (u) {
    let url = cut(u[0].startsWith("www.") ? "https://" + u[0] : u[0]);
    const d = url.match(/^https?:\/\/(?:dx\.)?doi\.org\/(10\.\d{4,9}\/.+)$/i);
    if (d) r.doi = cut(decodeURIComponent(d[1]));
    else r.url = url;
    t = (t.slice(0, u.index) + " " + t.slice(u.index! + u[0].length)).trim();
  }
  const d = !r.doi && t.match(DOI_RE);
  if (d) (r.doi = cut(d[1])), (t = t.replace(d[0], " ").replace(/\bdoi\s*[:：]?\s*$/i, "").trim());
  t = t.replace(/\bdoi\s*[:：]?\s*$/i, "").trim();
  // 이미 학교 모양: 저자(연도). 제목. 출처
  const done = t.match(/^(.+?)\s*\(\s*((?:19|20)\d\d|연도 미상|n\.d\.)\s*\)\s*\.?\s*(.*)$/);
  if (done) {
    r.authors = splitNames(done[1]);
    r.year = /\d/.test(done[2]) ? done[2] : "";
    const rest = done[3].split(/\.\s+|\.$/).map(tidy).filter(Boolean);
    r.title = rest[0] ?? "";
    r.source = rest.slice(1).join(". ");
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
    return new URL(url).hostname.replace(/^www\./, "");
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
  const seen = r.seen && url ? ` (${r.seen.replace(/\.$/, "")}. 확인)` : "";
  return [head, source && source !== title ? end(source) : "", url ? url + seen : ""].filter(Boolean).join(" ");
}

/** 빠진 것 (학생에게 보여 준다) */
export function missingOf(r: Ref): string[] {
  const out: string[] = [];
  if (r.ai) out.push("AI는 출처가 못 돼요");
  if (!r.title) out.push("제목");
  if (!r.authors.length && !r.source) out.push("저자나 펴낸 곳");
  if (!r.year) out.push("연도");
  return out;
}

const sortKey = (r: Ref) => (r.authors[0] ?? r.title).replace(/^[^가-힣A-Za-z0-9]+/, "");

/** 여러 줄 → 정리한 줄들. 같은 주소·같은 줄은 한 번만, 저자(없으면 제목) 가나다·ABC 순. AI를 적은 줄은 lines 에서 뺀다 */
export function formatRefs(text: string, style: CiteStyle, meta: Record<string, Meta> = {}): { refs: Ref[]; lines: string[] } {
  const seen = new Set<string>();
  const refs: Ref[] = [];
  for (const l of text.split("\n")) {
    const r = parseRef(l);
    if (!r) continue;
    const k = refKey(r);
    if (seen.has(k)) continue;
    seen.add(k);
    refs.push(withMeta(r, meta[k]));
  }
  refs.sort((a, b) => sortKey(a).localeCompare(sortKey(b), "ko"));
  return { refs, lines: refs.filter((r) => !r.ai).map((r) => formatRef(r, style)) };
}

/** 주소로 찾을 때의 열쇠: DOI면 "doi:…", 주소면 주소, 아니면 줄 */
export const refKey = (r: Ref) => (r.doi ? "doi:" + r.doi.toLowerCase() : r.url || "line:" + r.raw);

/** 문서에서 참고 칸: [소제목 줄, 칸 안 첫 줄, 칸 끝(안 포함)]. 없으면 null */
export function refsRange(lines: string[], heads: number[]): [number, number, number] | null {
  const sorted = [...heads].sort((a, b) => a - b);
  const i = sorted.findIndex((h) => /참고|출처|reference|bibliograph/i.test(lines[h]) && !/AI 활용/.test(lines[h]));
  if (i < 0) return null;
  const h = sorted[i];
  let to = sorted[i + 1] ?? lines.length;
  while (to > h + 1 && !lines[to - 1].trim()) to--;
  return [h, h + 1, to];
}

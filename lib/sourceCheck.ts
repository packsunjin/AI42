import "server-only";
import { lookup } from "node:dns";
import http from "node:http";
import https from "node:https";
import { isIP } from "node:net";
import zlib from "node:zlib";
import type { Readable } from "node:stream";
import { titleFits, yearsIn, type Checked, type Source, type Status } from "./sources";

/*
 * 출처 주소를 정말 열어 본다 (lib/sources.ts 가 찾은 것).
 * - 학교·집·서버 안 주소(127.0.0.1, 10.x, 192.168.x, 169.254.x …)와 80·443이 아닌 포트는 열지 않는다.
 *   이름을 찾은 주소를 그대로 써서 연결하니, 찾을 때와 연결할 때 주소가 바뀌는 속임수도 막힌다. 돌려보내기도 매번 다시 본다.
 * - 한 번에 6초, 앞 400KB만 읽는다. 같은 주소는 10분 동안 다시 안 연다.
 * - DOI는 doi.org 에 물어 없으면 "없는 DOI", 있으면 실제 제목·연도와 견준다.
 */
const ALLOW = (process.env.SOURCE_CHECK_ALLOW ?? "").split(",").filter(Boolean); // 시험할 때만: "127.0.0.1:3999"
const DOI = process.env.DOI_BASE ?? "https://doi.org/";
const MAX = 400_000;
const HTML = "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5";
const CSL = "application/vnd.citationstyles.csl+json, text/html;q=0.5";

/** 바깥에서 열 수 없는 주소 */
function inside(ip: string): boolean {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b < 32) || (a === 192 && (b === 168 || b === 0)) || (a === 198 && (b === 18 || b === 19));
  }
  // IPv6: 바깥 주소는 2나 3으로 시작한다. "::"로 시작하는 것(::1, ::ffff:10.0.0.1 …), f로 시작하는 것(fc·fd 안쪽, fe80 이웃, ff 여럿에게),
  // IPv4를 품은 것(64:ff9b:, 2002:)은 안쪽으로 이어질 수 있어서 막는다
  const v = ip.toLowerCase();
  return v.startsWith("::") || v.includes(".") || /^(f|64:ff9b:|2002:|2001:db8)/.test(v);
}
const fine = (ip: string, port: number) => !inside(ip) || ALLOW.includes(`${ip}:${port}`);
const err = (code: string) => Object.assign(new Error(code), { code });

type Got = { code: number; type: string; body: string; location?: string };

function decode(b: Buffer, type: string): string {
  const label = type.match(/charset=["']?([\w-]+)/i)?.[1] ?? b.subarray(0, 4096).toString("latin1").match(/<meta[^>]+charset=["']?([\w-]+)/i)?.[1] ?? "utf-8";
  try {
    return new TextDecoder(label).decode(b);
  } catch {
    return b.toString("utf8");
  }
}

/** 한 번 연다 (돌려보내기는 따라가지 않는다) */
function getOnce(u: URL, accept: string): Promise<Got> {
  return new Promise((done, fail) => {
    const port = Number(u.port || (u.protocol === "https:" ? 443 : 80));
    const host = u.hostname.replace(/^\[|\]$/g, "");
    if ((u.port && !ALLOW.includes(`${host}:${port}`)) || (isIP(host) && !fine(host, port))) return fail(err("EINSIDE"));
    const guard = (name: string, o: { all?: boolean }, cb: (...a: unknown[]) => void) =>
      lookup(name, { all: true }, (e, list) => {
        if (e) return cb(e);
        if (!list.length || list.some((a) => !fine(a.address, port))) return cb(err("EINSIDE"));
        return o?.all ? cb(null, list) : cb(null, list[0].address, list[0].family);
      });
    const req = (u.protocol === "https:" ? https : http).request(
      u,
      { headers: { "user-agent": "Mozilla/5.0 (compatible; GeuljariSourceCheck/1.0)", accept, "accept-language": "ko,en;q=0.8" }, lookup: guard as never, timeout: 6000 },
      (res) => {
        const code = res.statusCode ?? 0;
        const type = String(res.headers["content-type"] ?? "");
        const location = res.headers.location;
        res.on("error", () => {});
        if ((code >= 300 && code < 400) || code >= 400 || !/html|xml|json/i.test(type)) {
          res.destroy();
          return done({ code, type, body: "", location });
        }
        const enc = String(res.headers["content-encoding"] ?? "");
        const s: Readable = /gzip/.test(enc) ? res.pipe(zlib.createGunzip()) : /br/.test(enc) ? res.pipe(zlib.createBrotliDecompress()) : /deflate/.test(enc) ? res.pipe(zlib.createInflate()) : res;
        const parts: Buffer[] = [];
        let n = 0;
        const end = () => {
          res.destroy();
          done({ code, type, body: decode(Buffer.concat(parts), type), location });
        };
        s.on("data", (c: Buffer) => {
          parts.push(c);
          if ((n += c.length) >= MAX) end();
        });
        s.on("end", end);
        s.on("error", end);
        res.on("aborted", end);
      },
    );
    const t = setTimeout(() => req.destroy(err("ETIMEDOUT")), 8000);
    req.on("timeout", () => req.destroy(err("ETIMEDOUT")));
    req.on("error", fail);
    req.on("close", () => clearTimeout(t));
    req.end();
  });
}

const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", middot: "·", ndash: "–", mdash: "—", hellip: "…", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”" };
const unent = (s: string) =>
  s.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] !== "#") return ENT[e.toLowerCase()] ?? m;
    const c = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1));
    return c > 0 && c <= 0x10ffff ? String.fromCodePoint(c) : m;
  });

/** 페이지 제목: 논문 제목, 공유용 제목, <title> 순서로 */
function titleOf(html: string): string {
  const meta = (k: string) => {
    const tag = html.match(new RegExp(`<meta\\b[^>]*\\b(?:property|name)\\s*=\\s*["']${k}["'][^>]*>`, "i"))?.[0];
    const m = tag?.match(/\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    return m ? (m[1] ?? m[2]) : "";
  };
  const t = meta("citation_title") || meta("og:title") || html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "";
  return unent(t).replace(/\s+/g, " ").trim().slice(0, 200);
}

/** 페이지의 저자·연도·실린 곳 (논문 페이지의 citation_*, 기사 페이지의 og·article 태그) */
function metaOf(html: string): Pick<Checked, "year" | "authors" | "journal" | "site"> {
  const metas = (k: string) =>
    [...html.matchAll(new RegExp(`<meta\\b[^>]*\\b(?:property|name)\\s*=\\s*["']${k}["'][^>]*>`, "gi"))]
      .map((m) => m[0].match(/\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i))
      .map((m) => (m ? unent(m[1] ?? m[2]).trim() : ""))
      .filter(Boolean);
  const date = metas("citation_publication_date")[0] ?? metas("citation_date")[0] ?? metas("article:published_time")[0] ?? metas("dc.date")[0] ?? "";
  const year = Number(date.match(/(19|20)\d\d/)?.[0]) || undefined;
  const authors = [...metas("citation_author"), ...(metas("citation_author").length ? [] : metas("author"))].filter((a) => a.length <= 60 && !/^https?:/.test(a)).slice(0, 20);
  return { year, authors, journal: metas("citation_journal_title")[0], site: metas("og:site_name")[0] };
}

/** 열고, 돌려보내면 따라가서(5번까지) 무엇이 나오는지 */
async function open(s: Source): Promise<Omit<Checked, "key">> {
  const doi = !!s.doi;
  let u: URL;
  try {
    u = new URL(doi ? DOI + s.doi!.split("/").map(encodeURIComponent).join("/") : s.url!);
  } catch {
    return { status: "gone", why: "주소 모양이 이상해요." };
  }
  for (let hop = 0; hop < 6; hop++) {
    if (!/^https?:$/.test(u.protocol)) return { status: "inside" };
    u.username = u.password = u.hash = "";
    let g: Got;
    try {
      g = await getOnce(u, doi ? CSL : HTML);
    } catch (e) {
      const code = (e as { code?: string }).code;
      return { status: code === "EINSIDE" ? "inside" : code === "ENOTFOUND" ? "nosite" : "down" };
    }
    if (g.code >= 300 && g.code < 400 && g.location) {
      try {
        u = new URL(g.location, u);
      } catch {
        return { status: "down" };
      }
      continue;
    }
    if (doi && hop === 0 && (g.code === 404 || g.code === 400)) return { status: "nodoi" };
    if (g.code === 404 || g.code === 410 || g.code === 400) return { status: "gone" };
    if (g.code >= 500) return { status: "down" };
    if (g.code >= 400) return { status: "locked" };
    let title = "";
    let year = 0;
    let meta: Pick<Checked, "year" | "authors" | "journal" | "site"> = {}; // 참고문헌 정리(lib/cite.ts)가 쓴다
    if (/json/i.test(g.type)) {
      try {
        const j = JSON.parse(g.body);
        title = String([j.title].flat()[0] ?? "").replace(/<[^>]+>/g, "").trim();
        year = Number(j.issued?.["date-parts"]?.[0]?.[0]) || 0;
        const authors = (Array.isArray(j.author) ? j.author : [])
          .map((a: { given?: string; family?: string; literal?: string; name?: string }) => a.literal ?? a.name ?? [a.given, a.family].filter(Boolean).join(" "))
          .filter(Boolean)
          .slice(0, 20);
        meta = { year: year || undefined, authors, journal: String([j["container-title"]].flat()[0] ?? j.publisher ?? "").trim() || undefined };
      } catch {}
    } else if (g.body) {
      title = titleOf(g.body);
      meta = metaOf(g.body);
    }
    if (!title) return { status: "open", why: /pdf/i.test(g.type) ? "PDF 파일이에요." : undefined };
    const ys = yearsIn(s.text);
    if (year && ys.length && !ys.includes(year)) return { status: "differ", title, why: `연도가 달라요. 실제로는 ${year}년이에요.`, ...meta };
    const fits = titleFits(s.text, title);
    return { status: fits === null ? "open" : fits ? "ok" : "differ", title, ...meta };
  }
  return { status: "down", why: "다른 주소로 너무 많이 넘겨요." };
}

const g = globalThis as unknown as { __sources?: Map<string, { at: number; r: Omit<Checked, "key"> }> };
const kept = (g.__sources ??= new Map());

/** 출처들을 4개씩 동시에 열어 본다. 같은 주소·같은 줄은 10분 동안 기억한 것을 쓴다 */
export async function checkSources(list: Source[]): Promise<Checked[]> {
  const out: Checked[] = [];
  const todo = [...list];
  const work = async () => {
    for (let s = todo.shift(); s; s = todo.shift()) {
      const id = `${s.key}\n${s.text}`;
      const hit = kept.get(id);
      const r = hit && Date.now() - hit.at < 600_000 ? hit.r : await open(s);
      if (r.status !== "down") kept.set(id, { at: Date.now(), r });
      if (kept.size > 2000) kept.delete(kept.keys().next().value!);
      out.push({ key: s.key, ...r });
    }
  };
  await Promise.all([work(), work(), work(), work()]);
  return out;
}

export type { Status };

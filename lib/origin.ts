/*
 * 근거: 글의 문장마다 어디서 나왔는지. 이미 저장된 것(질문에 답한 것, 쓴 사람, AI 기록, 채팅, 할 일, 파일)만 본다.
 * 틀리게 붙이느니 안 붙인다: 글이 그대로 겹칠 때만 근거로 친다. 순수 함수라 브라우저·서버·node 어디서나 돈다.
 */

export type Src =
  | { k: "answer"; who: string; day: string; question: string; ai: number } // ai: 0 직접, 1 AI가 이음, 2 AI가 다듬음
  | { k: "typed"; who: string | null; pct: number } // who null: 누가 넣었는지 기록 없음
  | { k: "suggest"; who: string; by: string | null; via: string; day: string } // who: 누구의 AI, by: 수락한 사람
  | { k: "draft"; who: string; via: string; job: string; day: string } // who: 넣은 사람
  | { k: "chat"; who: string; day: string; text: string }
  | { k: "task"; who: string | null; title: string; day: string }
  | { k: "file"; who: string; name: string; day: string };

export type Origin = { from: number; to: number; text: string; kind: "문장" | "표" | "사진"; head: string; src: Src[] };

export type OriginData = {
  runs: { text: string; userId: number | null }[]; // lib/docs authorship (이어 붙이면 글 전체)
  names: Record<number, string>;
  heads: Set<number>; // 소제목 줄 (lib/docView headingLines)
  blocks: Set<number>; // 표·사진 줄 (lib/blocks blockLines)
  answers: { name: string; day: string; question: string; text: string; ai: number }[];
  suggestions: { name: string; by: string | null; via: string; day: string; replace: string }[]; // 수락된 것만
  drafts: { name: string; via: string; job: string; day: string; before: string | null }[]; // 넣기 전까지의 모든 버전 글, 오래된 순
  chats: { name: string; day: string; body: string }[]; // 사람이 쓴 것만
  tasks: { name: string | null; title: string; day: string }[]; // 끝낸 것만
  files: { name: string; who: string; day: string }[];
};

export const JOB_NAME: Record<string, string> = { draft: "AI 초안", polish: "AI가 다듬음", fit: "AI가 길이를 맞춤", "": "AI 글을 가져옴" };
export const ANSWER_HOW = ["직접 답함", "답을 AI가 문장으로 이음", "답을 AI가 다듬음"];

/** 비교용: 띄어쓰기·문장부호를 뺀다 */
export const flat = (s: string) => s.replace(/[\s.,!?·…'"‘’“”()[\]{}<>『』「」《》〈〉:;~\-–—_/]/g, "").toLowerCase();

/** 한 줄을 문장으로 나눈다. 마침표·물음표·느낌표 뒤에 띄어쓰기가 있을 때만 끊는다 */
export function splitLine(line: string): { at: number; text: string }[] {
  const out: { at: number; text: string }[] = [];
  const re = /[.!?。](?=\s+\S)/g;
  let start = 0;
  for (let m = re.exec(line); m; m = re.exec(line)) {
    const end = m.index + 1;
    if (/\d$/.test(line.slice(0, m.index)) && /^\s*\d/.test(line.slice(end))) continue; // "1. 2." 같은 번호
    push(out, line, start, end);
    start = end;
  }
  push(out, line, start, line.length);
  return out;
}
function push(out: { at: number; text: string }[], line: string, a: number, b: number) {
  const s = line.slice(a, b);
  const lead = s.length - s.trimStart().length;
  const t = s.trim();
  if (t) out.push({ at: a + lead, text: t });
}

/** 글을 문장·표·사진으로 나눈다. 소제목과 빈 줄은 뺀다 */
export function pieces(text: string, heads: Set<number>, blocks: Set<number>) {
  const out: Omit<Origin, "src">[] = [];
  const lines = text.split("\n");
  let pos = 0;
  let head = "";
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const at = pos;
    pos += l.length + 1;
    if (heads.has(i)) {
      head = l.trim();
      continue;
    }
    if (blocks.has(i)) {
      const photo = l.match(/^\s*\[사진:([^\]]+)\]/);
      const last = out[out.length - 1];
      if (photo) out.push({ from: at, to: at + l.length, text: photo[1].trim(), kind: "사진", head });
      else if (last?.kind === "표" && last.to + 1 === at) last.to = at + l.length;
      else if (l.trim()) out.push({ from: at, to: at + l.length, text: l.trim().replace(/^\[|\]$/g, "") || "표", kind: "표", head });
      continue;
    }
    for (const s of splitLine(l)) if (flat(s.text).length >= 2) out.push({ from: at + s.at, to: at + s.at + s.text.length, text: s.text, kind: "문장", head });
  }
  return out;
}

/** 두 글이 n자 넘게 그대로 겹치는지 (띄어쓰기·부호 빼고) */
function overlap(a: string, b: string, n: number): boolean {
  if (a.length < n || b.length < n) return false;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  for (let i = 0; i + n <= short.length; i++) if (long.includes(short.slice(i, i + n))) return true;
  return false;
}

const GENERIC_FILE = /^(image|img|photo|screenshot|스크린샷|사진|캡처|kakaotalk|제목없음|untitled|새파일|문서)\d*$/i;

/** 문장마다 근거를 붙인다 */
export function originOf(text: string, d: OriginData): Origin[] {
  // 글자마다 쓴 사람 (-1: 기록 없음)
  const owner = new Int32Array(text.length).fill(-1);
  let p = 0;
  for (const r of d.runs) {
    owner.fill(r.userId ?? -1, p, Math.min(text.length, p + r.text.length));
    p += r.text.length;
  }
  const ans = d.answers.map((a) => ({ a, f: flat(a.text) })).filter((x) => x.f.length >= 6);
  const sug = d.suggestions.map((s) => ({ s, f: flat(s.replace) })).filter((x) => x.f.length >= 4);
  const before = d.drafts.map((x) => (x.before == null ? null : flat(x.before)));
  const chats = d.chats.map((c) => ({ c, f: flat(c.body) })).filter((x) => x.f.length >= 10);
  // 10자 조각 → 그 조각이 있는 채팅 (채팅이 많아도 빠르게)
  const grams = new Map<string, Set<number>>();
  chats.forEach(({ f }, i) => {
    for (let j = 0; j + 10 <= f.length; j++) {
      const g = f.slice(j, j + 10);
      (grams.get(g) ?? grams.set(g, new Set()).get(g)!).add(i);
    }
  });
  const tasks = d.tasks.map((t) => ({ t, f: flat(t.title) })).filter((x) => x.f.length >= 6);
  const files = d.files.map((x) => ({ x, f: flat(x.name.replace(/\.[A-Za-z0-9]{1,5}$/, "")) }));

  return pieces(text, d.heads, d.blocks).map((pc) => {
    const src: Src[] = [];
    const f = flat(pc.text);
    // 쓴 사람
    const count = new Map<number, number>();
    let n = 0;
    for (let i = pc.from; i < pc.to; i++) {
      if (/\s/.test(text[i])) continue;
      count.set(owner[i], (count.get(owner[i]) ?? 0) + 1);
      n++;
    }
    const none = count.get(-1) ?? 0;
    // 질문에 답한 것: 답이 문장을 품거나 문장이 답을 품을 때
    if (pc.kind === "문장")
      for (const { a, f: af } of ans) if (af.includes(f) || f.includes(af)) src.push({ k: "answer", who: a.name, day: a.day, question: a.question, ai: a.ai });
    // 기록 없는 글자가 있으면 AI가 넣은 것인지 본다
    let ai = false;
    if (none) {
      for (const { s, f: sf } of sug)
        if (f.includes(sf) || (sf.includes(f) && f.length >= 4)) {
          src.push({ k: "suggest", who: s.name, by: s.by, via: s.via, day: s.day });
          ai = true;
        }
      // 받은 글: 그 글을 넣기 전에는 없고, 다음 글을 넣기 전에는 있던 문장
      if (!ai && none * 2 >= n && f.length >= 6)
        for (let i = 0; i < before.length; i++) {
          const b = before[i];
          const next = before[i + 1];
          if (b != null && !b.includes(f) && (i === before.length - 1 || (next != null && next.includes(f)))) {
            const x = d.drafts[i];
            src.push({ k: "draft", who: x.name, via: x.via, job: x.job, day: x.day });
            ai = true;
            break;
          }
        }
    }
    for (const [id, k] of [...count].sort((a, b) => b[1] - a[1]))
      if (id >= 0 || !ai) src.push({ k: "typed", who: id >= 0 ? (d.names[id] ?? null) : null, pct: Math.round((k / n) * 100) });
    // 채팅: 15자(짧은 문장은 그 80%, 10자 이상) 넘게 그대로 겹칠 때. 먼저 쓴 것 셋까지
    const need = Math.min(15, Math.max(10, Math.ceil(f.length * 0.8)));
    const near = new Set<number>();
    for (let j = 0; pc.kind === "문장" && j + 10 <= f.length; j++) grams.get(f.slice(j, j + 10))?.forEach((i) => near.add(i));
    if (near.size)
      src.push(
        ...[...near]
          .sort((a, b) => a - b)
          .map((i) => chats[i])
          .filter(({ f: cf }) => overlap(f, cf, need) || (cf.length >= 10 && f.includes(cf)))
          .slice(0, 3)
          .map(({ c }) => ({ k: "chat" as const, who: c.name, day: c.day, text: c.body })),
      );
    // 할 일: 끝낸 일 이름이 문장에 그대로 있을 때
    if (pc.kind === "문장") for (const { t, f: tf } of tasks) if (f.includes(tf)) src.push({ k: "task", who: t.name, title: t.title, day: t.day });
    // 파일: 사진 칸의 파일, 또는 뚜렷한 파일 이름이 문장에 있을 때
    for (const { x, f: xf } of files)
      if (pc.kind === "사진" ? x.name === pc.text : pc.kind === "문장" && xf.length >= 4 && !/^\d+$/.test(xf) && !GENERIC_FILE.test(xf) && f.includes(xf))
        src.push({ k: "file", who: x.who, name: x.name, day: x.day });
    return { ...pc, src };
  });
}

/** 기록이 하나라도 있는지 (쓴 사람이 기록된 것도 근거다) */
export const hasOrigin = (o: Origin) => o.src.some((s) => s.k !== "typed" || s.who !== null);
export const byAi = (o: Origin) => o.src.some((s) => s.k === "suggest" || s.k === "draft" || (s.k === "answer" && s.ai > 0));

/** 근거 한 줄 */
export function srcLine(s: Src): string {
  switch (s.k) {
    case "answer":
      return `${s.who}: "${s.question}"에 답함 (${s.day}${s.ai ? `, ${ANSWER_HOW[s.ai]}` : ""})`;
    case "typed":
      return s.who ? `쓴 사람 ${s.who} ${s.pct}%` : `쓴 사람 기록 없음 ${s.pct}%`;
    case "suggest":
      return `${s.who}의 ${s.via || "AI"} 제안${s.by ? `, 수락 ${s.by}` : ""} (${s.day})`;
    case "draft":
      return `${JOB_NAME[s.job] ?? JOB_NAME[""]} (${s.via}), 넣은 사람 ${s.who} (${s.day})`;
    case "chat":
      return `${s.who}의 채팅 (${s.day}): ${s.text.length > 60 ? s.text.slice(0, 60) + "…" : s.text}`;
    case "task":
      return `할 일 "${s.title}"${s.who ? `, ${s.who}` : ""} (${s.day})`;
    case "file":
      return `파일 "${s.name}", 올린 사람 ${s.who} (${s.day})`;
  }
}

/** 고른 글(quote)에 걸친 문장들 */
export function originsAt(all: Origin[], text: string, quote: string): Origin[] {
  const q = quote.trim();
  if (!q) return [];
  const at = text.indexOf(q);
  if (at >= 0) return all.filter((o) => o.to > at && o.from < at + q.length);
  const fq = flat(q);
  return fq.length >= 4 ? all.filter((o) => flat(o.text).includes(fq) || fq.includes(flat(o.text))) : [];
}

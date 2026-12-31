/*
 * 글자리 AI: 대충 쓴 답을 글에 넣을 말로 다듬는다. "120BPM 에서 150 머시기" → "120BPM에서 150BPM"
 * 이 기기에서만 돈다. 답은 서버로 가지 않는다(학습을 켠 사람의 짧은 답 짝만 이름을 가려 보낸다: lib/learnClient.ts). 모델은 우리가 직접 학습시킨 작은 인코더-디코더다(학습 코드: ai/).
 * 답에 없던 글자는 조사·말끝 같은 "더해도 되는 글자"에서만 고른다. 그래도 숫자·영어가 바뀌거나 내용이 빠지면 쓰지 않는다(trust).
 * 계산은 ai/model.py 와 똑같다. 하나를 바꾸면 둘 다 바꾼다.
 */

type F32 = Float32Array;
type Lin = { w: F32; b?: F32; out: number; in: number };
type Norm = { w: F32; b: F32 };
type Layer = { n1: Norm; n2: Norm; n3?: Norm; q: Lin; k: Lin; v: Lin; o: Lin; cq?: Lin; ck?: Lin; cv?: Lin; co?: Lin; a: Lin; b: Lin };
export type Model = {
  d: number; h: number; maxlen: number; step: number;
  rows: Map<number, number>; table: F32; cho: F32; jung: F32; jong: F32; pe: F32; pd: F32; bias: F32;
  enc: Layer[]; dec: Layer[]; ne: Norm; nd: Norm; wl: number[];
  added: Set<string>; // 더해도 되는 글자 (wl 을 글자로)
};

/* ---------- 글자 ↔ 번호 ---------- */
const PAD = 0, BOS = 1, EOS = 2, UNK = 3;
const SYM = "℃°·…→←↑↓×÷±μ‘’“”「」『』《》〈〉①②③④⑤⑥⑦⑧⑨⑩ⅠⅡⅢⅣ";
const EMO = 150 + SYM.length;
const HANGUL0 = 256;
const MAXLEN = 78;

function tok(c: string): number {
  const o = c.codePointAt(0)!;
  if (o >= 0xac00 && o <= 0xd7a3) return HANGUL0 + o - 0xac00;
  if (o >= 32 && o <= 126) return 4 + o - 32;
  if (o >= 0x3131 && o <= 0x3163) return 99 + o - 0x3131;
  const i = SYM.indexOf(c);
  if (i >= 0) return 150 + i;
  if (c === "～") return 4 + 126 - 32;
  if (/\p{So}/u.test(c) || (o >= 0x1f000 && o <= 0x1faff)) return EMO;
  return UNK;
}
const toIds = (s: string) => [...s.normalize("NFC")].map(tok);
function toText(ids: number[]) {
  return ids
    .map((i) => (i >= HANGUL0 ? String.fromCharCode(0xac00 + i - HANGUL0) : i >= 4 && i < 99 ? String.fromCharCode(32 + i - 4) : i >= 99 && i < 150 ? String.fromCharCode(0x3131 + i - 99) : i >= 150 && i < EMO ? SYM[i - 150] : ""))
    .join("");
}

/* ---------- 모델 파일 읽기 (ai/export.py 가 쓴 것) ---------- */
type Head = { cfg: { d: number; h: number; maxlen: number }; wl: number[]; rows: number[]; step: number; tensors: { name: string; shape: number[]; f32?: number; q8?: number; scale?: number }[] };

export function load(buf: ArrayBuffer): Model {
  if (new TextDecoder().decode(new Uint8Array(buf, 0, 4)) !== "GJAI") throw new Error("모델 파일이 아니에요.");
  const len = new DataView(buf).getUint32(8, true);
  const head: Head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 12, len)));
  const base = 12 + len;
  const get = (name: string): F32 => {
    const t = head.tensors.find((x) => x.name === name);
    if (!t) throw new Error(`모델에 ${name}이 없어요.`);
    const n = t.shape.reduce((a, b) => a * b, 1);
    if (t.f32 !== undefined) return new Float32Array(buf, base + t.f32, n);
    const q = new Int8Array(buf, base + t.q8!, n);
    const s = new Float32Array(buf, base + t.scale!, t.shape[0]);
    const out = new Float32Array(n);
    const cols = t.shape[1];
    for (let r = 0; r < t.shape[0]; r++) for (let c = 0; c < cols; c++) out[r * cols + c] = q[r * cols + c] * s[r];
    return out;
  };
  const d = head.cfg.d;
  const norm = (p: string): Norm => ({ w: get(`${p}.weight`), b: get(`${p}.bias`) });
  const layer = (p: string, cross: boolean): Layer => {
    const a = get(`${p}.ff.a.weight`);
    const f = a.length / d;
    return {
      n1: norm(`${p}.n1`), n2: norm(`${p}.n2`), n3: cross ? norm(`${p}.n3`) : undefined,
      q: { w: get(`${p}.att.q.weight`), out: d, in: d }, k: { w: get(`${p}.att.k.weight`), out: d, in: d },
      v: { w: get(`${p}.att.v.weight`), out: d, in: d }, o: { w: get(`${p}.att.o.weight`), out: d, in: d },
      ...(cross && {
        cq: { w: get(`${p}.cross.q.weight`), out: d, in: d }, ck: { w: get(`${p}.cross.k.weight`), out: d, in: d },
        cv: { w: get(`${p}.cross.v.weight`), out: d, in: d }, co: { w: get(`${p}.cross.o.weight`), out: d, in: d },
      }),
      a: { w: a, b: get(`${p}.ff.a.bias`), out: f, in: d }, b: { w: get(`${p}.ff.b.weight`), b: get(`${p}.ff.b.bias`), out: d, in: f },
    };
  };
  const count = (p: string) => head.tensors.filter((t) => t.name.startsWith(p) && t.name.endsWith(".n1.weight")).length;
  return {
    d, h: head.cfg.h, maxlen: head.cfg.maxlen, step: head.step,
    rows: new Map(head.rows.map((id, i) => [id, i])), table: get("emb.rows"),
    cho: get("emb.cho"), jung: get("emb.jung"), jong: get("emb.jong"), pe: get("pe"), pd: get("pd"), bias: get("bias"),
    enc: Array.from({ length: count("enc.") }, (_, i) => layer(`enc.${i}`, false)),
    dec: Array.from({ length: count("dec.") }, (_, i) => layer(`dec.${i}`, true)),
    ne: norm("ne"), nd: norm("nd"), wl: head.wl, added: new Set(head.wl.map((i) => toText([i]))),
  };
}

/* ---------- 계산 ---------- */
/** 글자 하나의 벡터: 자기 칸 + (한글이면) 초성·중성·종성 */
function embed(m: Model, id: number, out: F32, at: number) {
  const d = m.d;
  const r = m.rows.get(id);
  for (let i = 0; i < d; i++) out[at + i] = r === undefined ? 0 : m.table[r * d + i];
  if (id >= HANGUL0) {
    const h = id - HANGUL0, c = Math.floor(h / 588) * d, j = (Math.floor(h / 28) % 21) * d, k = (h % 28) * d;
    for (let i = 0; i < d; i++) out[at + i] += m.cho[c + i] + m.jung[j + i] + m.jong[k + i];
  }
}

function norm(x: F32, n: Norm, T: number, d: number): F32 {
  const y = new Float32Array(T * d);
  for (let t = 0; t < T; t++) {
    let mean = 0, v = 0;
    for (let i = 0; i < d; i++) mean += x[t * d + i];
    mean /= d;
    for (let i = 0; i < d; i++) v += (x[t * d + i] - mean) ** 2;
    const s = 1 / Math.sqrt(v / d + 1e-5);
    for (let i = 0; i < d; i++) y[t * d + i] = (x[t * d + i] - mean) * s * n.w[i] + n.b[i];
  }
  return y;
}

function apply(l: Lin, x: F32, T: number): F32 {
  const y = new Float32Array(T * l.out);
  for (let t = 0; t < T; t++) {
    const xo = t * l.in;
    for (let o = 0; o < l.out; o++) {
      let s = l.b ? l.b[o] : 0;
      const wo = o * l.in;
      for (let i = 0; i < l.in; i++) s += l.w[wo + i] * x[xo + i];
      y[t * l.out + o] = s;
    }
  }
  return y;
}

const gelu = (x: F32) => {
  for (let i = 0; i < x.length; i++) {
    const v = x[i];
    x[i] = 0.5 * v * (1 + Math.tanh(0.7978845608028654 * (v + 0.044715 * v * v * v)));
  }
  return x;
};

/** q 의 자리마다 k·v 를 본다. 머리(h)마다 따로 */
function attend(q: F32, k: F32, v: F32, T: number, S: number, d: number, h: number, causalFrom = -1): F32 {
  const dk = d / h, out = new Float32Array(T * d), sc = new Float32Array(S), scale = 1 / Math.sqrt(dk);
  for (let t = 0; t < T; t++) {
    const upto = causalFrom < 0 ? S : Math.min(S, causalFrom + t + 1);
    for (let hh = 0; hh < h; hh++) {
      const off = hh * dk;
      let mx = -Infinity;
      for (let s = 0; s < upto; s++) {
        let a = 0;
        for (let i = 0; i < dk; i++) a += q[t * d + off + i] * k[s * d + off + i];
        sc[s] = a * scale;
        if (sc[s] > mx) mx = sc[s];
      }
      let sum = 0;
      for (let s = 0; s < upto; s++) sum += sc[s] = Math.exp(sc[s] - mx);
      for (let s = 0; s < upto; s++) {
        const p = sc[s] / sum;
        for (let i = 0; i < dk; i++) out[t * d + off + i] += p * v[s * d + off + i];
      }
    }
  }
  return out;
}

const addTo = (x: F32, y: F32) => {
  for (let i = 0; i < x.length; i++) x[i] += y[i];
};

/** 다듬기. 못 하면 out 이 빈 문자열. low: 고른 글자 가운데 가장 자신 없던 것의 확률 */
export function run(m: Model, text: string): { out: string; low: number } {
  const src = toIds(text.replace(/\s+/g, " ").trim()).slice(0, MAXLEN);
  if (!src.length || src.includes(UNK)) return { out: "", low: 0 }; // 모르는 글자(한자, ㎖ 같은 것)는 다시 쓸 수 없으니 손대지 않는다
  const { d, h } = m, T = src.length;
  let x = new Float32Array(T * d);
  src.forEach((id, t) => {
    embed(m, id, x, t * d);
    for (let i = 0; i < d; i++) x[t * d + i] += m.pe[t * d + i];
  });
  for (const l of m.enc) {
    const y = norm(x, l.n1, T, d);
    addTo(x, apply(l.o, attend(apply(l.q, y, T), apply(l.k, y, T), apply(l.v, y, T), T, T, d, h), T));
    addTo(x, apply(l.b, gelu(apply(l.a, norm(x, l.n2, T, d), T)), T));
  }
  const mem = norm(x, m.ne, T, d);
  const cross = m.dec.map((l) => ({ k: apply(l.ck!, mem, T), v: apply(l.cv!, mem, T) }));

  // 고를 수 있는 글자: 답에 있던 것 + 더해도 되는 것
  const pick = [...new Set([...src, ...m.wl, EOS])].filter((i) => i !== PAD && i !== BOS && i !== UNK && i !== EMO);
  const W = new Float32Array(pick.length * d);
  pick.forEach((id, a) => embed(m, id, W, a * d));

  const cache = m.dec.map(() => ({ k: new Float32Array(MAXLEN * d), v: new Float32Array(MAXLEN * d) }));
  const out: number[] = [], sc = new Float32Array(pick.length);
  let prev = BOS, low = 1;
  const most = Math.min(MAXLEN - 1, T * 2 + 12);
  for (let step = 0; step < most; step++) {
    let y: F32 = new Float32Array(d);
    embed(m, prev, y, 0);
    for (let i = 0; i < d; i++) y[i] += m.pd[step * d + i];
    m.dec.forEach((l, li) => {
      const a = norm(y, l.n1, 1, d);
      const c = cache[li];
      c.k.set(apply(l.k, a, 1), step * d);
      c.v.set(apply(l.v, a, 1), step * d);
      addTo(y, apply(l.o, attend(apply(l.q, a, 1), c.k, c.v, 1, step + 1, d, h), 1));
      const b = norm(y, l.n2, 1, d);
      addTo(y, apply(l.co!, attend(apply(l.cq!, b, 1), cross[li].k, cross[li].v, 1, T, d, h), 1));
      addTo(y, apply(l.b, gelu(apply(l.a, norm(y, l.n3!, 1, d), 1)), 1));
    });
    y = norm(y, m.nd, 1, d);
    let best = -1, top = -Infinity;
    for (let a = 0; a < pick.length; a++) {
      let s = m.bias[pick[a]];
      for (let i = 0; i < d; i++) s += y[i] * W[a * d + i];
      if ((sc[a] = s) > top) (top = s), (best = pick[a]);
    }
    let sum = 0;
    for (let a = 0; a < pick.length; a++) sum += Math.exp(sc[a] - top);
    low = Math.min(low, 1 / sum);
    if (best === EOS) return { out: toText(out).trim(), low };
    out.push(best);
    prev = best;
  }
  return { out: "", low: 0 }; // 끝을 못 냈으면 믿지 않는다
}

/* ---------- 모델에 넣기 전에 ---------- */
const FULL: Record<string, string> = {
  통과: "통합과학", 통사: "통합사회", 생명: "생명과학", 생과: "생명과학", 지과: "지구과학",
  사문: "사회·문화", 생윤: "생활과 윤리", 기가: "기술·가정", 확통: "확률과 통계", 미적: "미적분",
};
/** 규칙으로 먼저 고칠 것: 과목 줄임말("통과 시간"), 욕, 자주 틀리는 맞춤법 */
export const prep = (s: string) =>
  s.replace(/(통과|통사|생명|생과|지과|사문|생윤|기가|확통|미적)(?=\s?(?:시간|수업|과목|교과|단원|선생님|쌤|수행|숙제|책))/g, (w) => FULL[w])
    .replace(/존나|졸라|존내|ㅈㄴ/g, "매우")
    .replace(/되서/g, "돼서").replace(/됬/g, "됐").replace(/되요/g, "돼요");
/** 이보다 자신 없게 고른 글자가 있으면 쓰지 않는다 (cases.tsv 로 맞춤) */
export const SURE = 0.6;

/* ---------- 띄어쓰기만 (내기 전 점검) ---------- */

/** 이미 쓴 글은 더 엄하게: 400문장에서 괜히 바꾼 것이 1개 (ai/README.md) */
export const SPACE_SURE = 0.8;
const NOT_START = /^[았었였랐렸쳤켰혔졌왔웠됐했갔봤썼났냈섰는을를]/; // 낱말 첫 글자로 안 오는 것: "자 랐다"
const JOSA = /^(을|를|은|는|이|가|에|의|과|와|도|만|로|으로|에서|까지|부터|처럼|보다|마다|밖에|뿐|들|께|한테|이나|나|랑|이랑|하고)(?![가-힣])/;

/** src 와 out 이 띄어쓰기만 다르고, 띄우거나 붙인 자리가 말이 되면 true */
export function spacingOnly(src: string, out: string): boolean {
  const bare = (s: string) => s.replace(/\s+/g, "");
  if (bare(src) !== bare(out) || src.replace(/\s+/g, " ").trim() === out.replace(/\s+/g, " ").trim()) return false;
  // 글자 사이마다 띄어 있는지
  const gaps = (s: string) => {
    const g: boolean[] = [];
    for (const ch of s.trim()) if (/\s/.test(ch)) g[g.length - 1] = true; else g.push(false);
    return g;
  };
  const a = gaps(src), b = gaps(out), chars = bare(src);
  for (let i = 0; i < chars.length - 1; i++) {
    if (a[i] === b[i]) continue;
    if (b[i] && NOT_START.test(chars.slice(i + 1))) return false; // 새로 띄운 자리
    if (!b[i]) {
      // 붙인 자리는 원래 따로 있던 낱말이 조사일 때만: "마론 과" → "마론과"
      let j = i + 1;
      while (j < chars.length - 1 && !a[j]) j++;
      if (!JOSA.test(chars.slice(i + 1, j + 1))) return false;
    }
  }
  return true;
}

/** 이미 쓴 문장의 띄어쓰기만 고친 것. 자신 없거나 고칠 게 없으면 null. 모델은 끝의 마침표를 빼먹어서 떼고 돌린다 */
export function spaceFix(m: Model, s: string): string | null {
  const tail = s.match(/[.!?…]+$/)?.[0] ?? "", body = s.slice(0, s.length - tail.length).trim();
  if (!body) return null;
  const r = run(m, body);
  return r.low >= SPACE_SURE && spacingOnly(body, r.out) ? r.out + tail : null;
}

/* ---------- 믿어도 되는지 ---------- */
const nums = (s: string) => (s.match(/\d+(?:[.,]\d+)*/g) ?? []).map((n) => n.replace(/,/g, "")).sort().join(" ");
const latin = (s: string) => new Set((s.match(/[A-Za-z]+/g) ?? []).map((w) => w.toLowerCase()));
/** 학생이 한글로 쓴 단위: 영어로 바꿔도 된다 */
const UNIT_FIX: [RegExp, string][] = [[/센[치티]/, "cm"], [/그람/, "g"], [/도씨/, "c"], [/미리/, "ml"]];
const UNITS = /센[치티](?:미터)?|그람|도씨|퍼센트|퍼(?![가-힣])|프로(?![가-힣])|미리(?:리터)?/g;
/** 빼도 되는 말: ㅋㅋ, 그림 글자, 머시기, 정도, 그냥, 숫자 사이의 "인가"·"나" */
const NOISE = /[ㄱ-ㅎㅏ-ㅣ]+|\p{Extended_Pictographic}/gu;
const FILLER = /머시기|뭐시기|거시기|뭐더라|정도|쯤|인가|그리고|그러니까|그니까|같은 ?거|(?<=^|\s)(?:어|음|아|아니|그|그거|그냥|걍|막|뭐|좀|약간|이제|아마)(?=[\s.,!?~…]|$)|(?<=^|\s)한(?= ?\d)|(?<=[\w%/가-힣])(?:이나|나)(?= ?\d)|(?<=[\w%/가-힣])(?:이랑|랑|하고)(?=\s)|사이(?=[\s.,!?~…]|$)/gu;
/** 바뀌어도 되는 말끝: "거 같음", "인 듯", "이에요", "했는데", "한테", "했어"의 "어" */
const ENDING = /\s*(?:(?:거|것) ?같\S*|듯\S*|이?(?:에요|예요|었어요?|였어요?|었음|였음|엇음|엿음|었나|였나|야|임)|(?:는|은|던)데|더라|거든|니까|한테|에게|이랑|랑|하고|께|[음함됨임어요지네는은인할된던]|[.!?~…,]+)$/u;
function core(s: string) {
  let t = s.replace(NOISE, " ").replace(FILLER, " ").replace(UNITS, "").trim();
  for (let i = 0; i < 4; i++) t = t.replace(ENDING, "").trim();
  return t;
}
const ko = (s: string) => [...s].filter((c) => /[가-힣]/.test(c));
const cho = (c: string) => Math.floor((c.charCodeAt(0) - 0xac00) / 588);

/** 답에 없던 두 글자 짝 (조사·말끝이 아닌 글자끼리). 글자를 맞바꾸거나("기사" → "사기") 엉뚱하게 이으면 생긴다 */
function strange(answer: string, out: string, added: Set<string>) {
  const flat = bare(answer.replace(/\s+/g, ""));
  for (const w of out.split(/\s+/)) {
    const k = [...w];
    for (let i = 1; i < k.length; i++) {
      const [x, y] = [k[i - 1], k[i]];
      if (/^[가-힣]{2}$/.test(x + y) && !added.has(x) && !added.has(y) && !flat.includes(bare(x + y))) return true;
    }
  }
  return false;
}
/** 받침을 뗀 글자: 오타 고친 것("어쨋든" → "어쨌든")은 같은 글자로 본다 */
const bare = (s: string) => s.replace(/[가-힣]/g, (c) => String.fromCharCode(c.charCodeAt(0) - ((c.charCodeAt(0) - 0xac00) % 28)));

const LONE = /(?<=^|\s)(?:에|을|를|은|는|이|가|도|만|의|로|와|과|에서|으로)(?=\s|$)/g;
/** 군말·ㅋㅋ·단위·"약"을 뺀 한글만 */
const flat = (s: string) => ko(s.replace(NOISE, " ").replace(FILLER, " ").replace(UNITS, "").replace(/(?<=^|\s)약(?=\s)/g, " ")).join("");
const last = (s: string) => s.replace(NOISE, " ").replace(FILLER, " ").replace(/[.!?~…,]+/g, " ").trim().split(/\s+/).pop() ?? "";
const JUNG = "ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ";
/** 끝말이 풀이말(했다·배우다가·빠져서)인지. 아니면 이름(보고서·저녁으로)이다 */
function verbal(w: string) {
  if (/(?:다|다가|고|며|면|니까|는데|지만|려고|도록|게|요|음|함|됨|임|짐|았|었|였|했|됐|던|할|한|된|는)$/.test(w)) return true;
  const c = w.at(-2) ?? "", k = c.charCodeAt(0) - 0xac00;
  return w.endsWith("서") && k >= 0 && k < 11172 && k % 28 === 0 && "ㅏㅓㅕㅐㅘㅝㅙ".includes(JUNG[Math.floor(k / 28) % 21]);
}
const count = (s: string, re: RegExp) => (s.match(re) ?? []).length;

/** 다듬은 말을 써도 되는지: 숫자·영어는 그대로, 늘어난 것은 조금, 빠진 내용은 거의 없이, 글자 순서는 그대로 */
export function trust(answer: string, out: string, added?: Set<string>): boolean {
  if (!out.trim()) return false;
  if (nums(answer) !== nums(out)) return false;
  const ok = latin(answer);
  for (const [re, u] of UNIT_FIX) if (re.test(answer)) ok.add(u);
  for (const w of latin(out)) if (!ok.has(w)) return false;
  if (out.length > answer.length * 1.6 + 12) return false; // 같은 말을 되풀이했다
  if (added && strange(answer, out, added)) return false; // 글자를 맞바꿨다
  if (count(out, LONE) > count(answer, LONE)) return false; // 조사를 떼어 썼다 ("10번 중 에")
  if (last(out) === last(answer) && !verbal(last(answer)) && flat(out).length > flat(answer).length) return false; // 이름에 조사를 끼웠다 ("국립농업과학원을 보고서")
  const ws = out.split(/\s+/);
  for (let i = 1; i < ws.length; i++) {
    const [x, y] = [ws[i - 1], ws[i]];
    if (x !== y && x.endsWith(y) && /[가-힣]/.test(y) && !answer.includes(x + " " + y)) return false; // 말끝을 한 번 더 ("빠져서 서")
  }
  const twice = out.match(/([가-힣]{2,})\s+\1/);
  if (twice && !answer.includes(twice[1] + " " + twice[1])) return false; // 같은 말을 두 번 ("있어서 있어서")
  for (const [x] of answer.matchAll(/([가-힣])\1/g)) if (!out.includes(x)) return false; // 겹친 글자가 줄었다 ("미리리터" → "미리터")
  if (count(out, /,/g) > count(answer, /,/g) && !/랑|하고|그리고|및|이나|[,·/]/.test(answer)) return false; // 없던 쉼표: 한 말을 둘로 나눴다
  const [a, b] = [ko(core(answer)), ko(out)];
  if (a.length >= 5 && b.length < a.length * 0.6) return false; // 내용이 빠졌다
  const end = a.slice(-2), tail = b.slice(-6);
  if (end.length && !(end.some((c) => tail.includes(c)) && tail.some((c) => cho(c) === cho(end[end.length - 1])))) return false; // 끝말이 빠졌다
  if (a.length < 8) return true;
  const got = new Set(b), own = [...new Set(a)];
  return own.filter((c) => got.has(c)).length >= own.length * 0.7; // 다른 말로 바꿔 썼다
}

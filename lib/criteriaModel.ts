/*
 * 누가 써도 같은 문장을 고르는 작은 모델 (ai/criteria/train.py 가 만든다).
 * 글자 1~3그램 해시 + 로지스틱 회귀. 이 브라우저에서만 돈다.
 */

export type Model = { labels: string[]; dim: number; rules: boolean; th: number; scale: number; b: number[]; w: number[] };

// FNV-1a. train.py 의 h 와 같아야 한다
function hash(s: string, d: number) {
  let x = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return x % d;
}

/** 항목마다 확률 */
export function probs(m: Model, text: string): number[] {
  const t = " " + text.trim() + " ";
  const on = new Set<number>();
  for (let n = 1; n <= 3; n++) for (let i = 0; i + n <= t.length; i++) on.add(hash(t.slice(i, i + n), m.dim));
  const norm = Math.max(1, Math.sqrt(on.size));
  const rows = m.w.length / m.labels.length;
  return m.labels.map((_, k) => {
    let z = m.b[k];
    for (const j of on) z += (m.w[k * rows + j] * m.scale) / norm;
    return 1 / (1 + Math.exp(-z));
  });
}

/** 문턱을 넘은 항목 이름들 */
export const predictWith = (m: Model, text: string) => probs(m, text).flatMap((p, k) => (p > m.th ? [m.labels[k]] : []));

let cached: Promise<Model | null> | null = null;
/** public/ai/criteria-model.json 을 한 번만 받는다. 못 받으면 null (규칙만 쓴다) */
export const loadModel = () =>
  (cached ??= fetch("/ai/criteria-model.json")
    .then((r) => (r.ok ? (r.json() as Promise<Model>) : null))
    .catch(() => null));

/** analyze 의 gen 자리에 넣는다 */
export const genWith = (m: Model) => (s: string) => predictWith(m, s).includes("gen");

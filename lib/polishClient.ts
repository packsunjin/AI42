"use client";

/*
 * 글자리 AI 부르기 (lib/polish.ts). 처음 한 번 모델(약 4MB)을 받고, 그다음부터는 이 기기에서 바로 다듬는다.
 * 못 다듬거나 믿을 수 없으면 null: 그러면 규칙으로 넣는다(lib/gaps.ts).
 */
export const MODEL_URL = "/ai/polish-1.bin";
const LONGEST = 76; // 이보다 긴 답은 다듬지 않는다 (모델이 한 번에 보는 길이)

let worker: Worker | null | undefined;
let seq = 0;
const waiting = new Map<number, (r: { out: string | null; failed?: boolean }) => void>();
const memo = new Map<string, Promise<string | null>>();

function start() {
  if (worker !== undefined) return worker;
  try {
    worker = new Worker(new URL("./polish.worker.ts", import.meta.url));
    worker.onmessage = (e: MessageEvent<{ id: number; out: string | null; failed?: boolean }>) => {
      waiting.get(e.data.id)?.(e.data);
      waiting.delete(e.data.id);
    };
  } catch {
    worker = null; // Worker를 못 쓰는 브라우저: 규칙만 쓴다
  }
  return worker;
}

const ask = (text: string, space = false) =>
  new Promise<{ out: string | null; failed?: boolean }>((done) => {
    const w = start();
    if (!w) return done({ out: null, failed: true });
    const id = ++seq;
    waiting.set(id, done);
    w.postMessage({ id, url: MODEL_URL, text, space });
  });

const spaced = new Map<string, Promise<string | null>>();
/** 이미 쓴 문장의 띄어쓰기만 고친 것. 고칠 것이 없거나 자신 없으면 null. 못 돌렸으면 undefined (모델을 못 받음) */
export function spacing(sentence: string): Promise<string | null | undefined> {
  const s = sentence.trim();
  if (!s || [...s].length > LONGEST) return Promise.resolve(null);
  if (!spaced.has(s))
    spaced.set(
      s,
      ask(s, true).then((r) => {
        if (r.failed) spaced.delete(s);
        return r.failed ? (undefined as unknown as null) : r.out;
      }),
    );
  return spaced.get(s)!;
}

/** 다듬은 답. 같은 답은 한 번만 계산한다. 모델을 못 받았으면 다음에 다시 해 본다 */
export function polish(answer: string): Promise<string | null> {
  const a = answer.replace(/\s+/g, " ").trim();
  if ([...a].length > LONGEST) return Promise.resolve(null);
  // 이미 보고서 말투(…다)로 끝난 답은 그대로 둔다. 다듬다가 "효모 3g을" → "효모가 3g을"처럼 망친 적이 있다
  if (/[가-힣]다[.!]?$/.test(a)) return Promise.resolve(null);
  if (!memo.has(a)) {
    const p = ask(a).then((r) => {
      if (r.failed) memo.delete(a);
      return r.out;
    });
    memo.set(a, p);
  }
  return memo.get(a)!;
}

/** 미리 받아 두기: 답을 적기 시작할 때 부른다 */
export const warm = () => void polish("");

/// <reference lib="webworker" />
// 글자리 AI를 화면과 따로 돌린다. 계산하는 동안에도 글자가 밀리지 않게
import { load, prep, run, spaceFix, SURE, trust, type Model } from "./polish";
import { cleanAi } from "./aiJosa";

let model: Promise<Model> | null = null;

self.onmessage = async (e: MessageEvent<{ id: number; url: string; text: string; space?: boolean }>) => {
  const { id, url, text, space } = e.data;
  try {
    model ??= fetch(url).then((r) => {
      if (!r.ok) throw new Error(`모델을 받지 못했어요 (${r.status})`);
      return r.arrayBuffer();
    }).then(load);
    const m = await model;
    if (space) return void self.postMessage({ id, out: spaceFix(m, text) }); // 이미 쓴 문장: 띄어쓰기만, 아주 자신 있을 때만
    const src = prep(text), r = src ? run(m, src) : { out: "", low: 0 };
    const fine = r.out && r.low >= SURE && trust(src, r.out, m.added);
    // 틀릴 만한 조사는 되돌리고, 말끝은 받는 쪽이 규칙으로 바꾼다 (lib/aiJosa.ts, lib/tone.ts)
    const best = fine ? cleanAi(src, r.out) : src;
    self.postMessage({ id, out: best !== text ? best : null });
  } catch {
    model = null; // 다음에 다시 받아 본다
    self.postMessage({ id, out: null, failed: true });
  }
};

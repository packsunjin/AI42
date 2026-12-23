/// <reference lib="webworker" />
// 글자리 AI를 화면과 따로 돌린다. 계산하는 동안에도 글자가 밀리지 않게
import { load, prep, run, SURE, trust, type Model } from "./polish";

let model: Promise<Model> | null = null;

self.onmessage = async (e: MessageEvent<{ id: number; url: string; text: string }>) => {
  const { id, url, text } = e.data;
  try {
    model ??= fetch(url).then((r) => {
      if (!r.ok) throw new Error(`모델을 받지 못했어요 (${r.status})`);
      return r.arrayBuffer();
    }).then(load);
    const m = await model;
    const src = prep(text), r = src ? run(m, src) : { out: "", low: 0 };
    const fine = r.out && r.low >= SURE && trust(src, r.out, m.added);
    self.postMessage({ id, out: fine ? r.out : src !== text ? src : null }); // 모델을 못 믿으면 규칙으로 고친 것만
  } catch {
    model = null; // 다음에 다시 받아 본다
    self.postMessage({ id, out: null, failed: true });
  }
};

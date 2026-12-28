"use client";

/*
 * 글 쓰는 AI: 보고서 초안을 이 기기에서 칸마다 쓴다. 글은 밖으로 나가지 않고, 키도 돈도 필요 없다.
 * WebGPU로 작은 언어 모델(Qwen3.5 2B, Apache-2.0)을 @mlc-ai/web-llm(Apache-2.0)으로 돌린다.
 * 처음 한 번 모델을 Hugging Face에서 받아 브라우저에 넣어 두고, 그다음부터는 인터넷 없이도 쓴다.
 * 계산은 writer.worker.ts 에서 해서 쓰는 동안에도 화면이 멈추지 않는다.
 */
import type { MLCEngineInterface } from "@mlc-ai/web-llm";
import { assemble, checkPart, hole, memoOf, messagesFor, partsOf, piecesOf, type Style } from "./localDraft";

/** 그래픽 칩이 16비트 계산을 하면 f16(더 작고 빠름), 아니면 f32 */
const MODEL = { f16: "Qwen3.5-2B-q4f16_1-MLC", f32: "Qwen3.5-2B-q4f32_1-MLC" };
export const WRITER_SIZE = "약 1.1GB";

type Gpu = { requestAdapter(): Promise<{ features: Set<string>; limits: { maxBufferSize: number } } | null> };
export type Can = { ok: true; model: string; kept: boolean } | { ok: false; why: string };

/** 이 기기에서 돌릴 수 있는지, 모델을 이미 받아 두었는지 */
export async function canWrite(): Promise<Can> {
  const gpu = (navigator as Navigator & { gpu?: Gpu }).gpu;
  if (!gpu) return { ok: false, why: "이 브라우저는 WebGPU가 없어서 글 쓰는 AI를 못 돌려요. 크롬·엣지 최신 버전이나 iOS 26 이상 사파리에서 돼요." };
  const a = await gpu.requestAdapter().catch(() => null);
  if (!a) return { ok: false, why: "이 기기의 그래픽 칩을 쓸 수 없어서 글 쓰는 AI를 못 돌려요." };
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  if (mem && mem < 4) return { ok: false, why: "이 기기는 메모리가 모자라서 글 쓰는 AI를 못 돌려요 (4GB 이상 필요)." };
  const model = a.features.has("shader-f16") ? MODEL.f16 : MODEL.f32;
  const { hasModelInCache } = await import("@mlc-ai/web-llm");
  return { ok: true, model, kept: await hasModelInCache(model).catch(() => false) };
}

let engine: Promise<MLCEngineInterface> | null = null;
let worker: Worker | null = null;

/** 다음에 누를 때 새로 올리게 한다. 다 받은 파일은 브라우저에 남아 있어서 이어 받는다 */
function reset() {
  worker?.terminate();
  worker = null;
  engine = null;
}

/** 모델 받기와 올리기. 받는 동안 0~1 */
export function loadWriter(model: string, onProgress: (done: number) => void): Promise<MLCEngineInterface> {
  engine ??= (async () => {
    void navigator.storage?.persist?.().catch(() => {}); // 받아 둔 모델을 브라우저가 지우지 않게
    const { CreateWebWorkerMLCEngine } = await import("@mlc-ai/web-llm");
    worker = new Worker(new URL("./writer.worker.ts", import.meta.url), { type: "module" });
    return await CreateWebWorkerMLCEngine(worker, model, { initProgressCallback: (r) => onProgress(r.progress) });
  })().catch((e) => {
    reset();
    throw e;
  });
  return engine;
}

/** 오류를 학생이 알아들을 말로 */
export function whyFailed(e: unknown): string {
  const why = e instanceof Error ? e.message : String(e);
  if (/Request failed|Failed to fetch|NetworkError|network|429/i.test(why)) return "글 쓰는 AI를 받다가 끊겼어요. 다시 누르면 받은 데서 이어 받아요.";
  if (/QuotaExceeded|quota|storage/i.test(why)) return "이 기기에 저장할 곳이 모자라서 글 쓰는 AI를 받지 못했어요. 사진이나 앱을 지우고 다시 해 보세요.";
  if (/device|adapter|GPU|Instance|lost|out of memory|OOM/i.test(why)) return "이 기기의 그래픽 칩으로는 글 쓰는 AI를 돌리지 못했어요. 다른 기기나 크롬 최신 버전에서 해 보세요.";
  return `글 쓰는 AI를 못 돌렸어요. ${why.slice(0, 120)}`.trim();
}

/**
 * 칸마다 초안을 쓴다 (lib/localDraft.ts). 쓰는 동안 지금까지 쓴 글과 몇 번째 칸인지를 onText 로.
 * 아직 안 쓴 칸은 메모 그대로, 재료가 없는 칸은 [무엇을 쓸지]로 둔다
 */
export async function draft(text: string, style: Style, onText: (soFar: string, at: number, of: number) => void, stop: AbortSignal) {
  return write(await engine!, text, style, onText, stop).catch((err) => {
    reset(); // 쓰다가 그래픽 칩이 끊기면 다음에 누를 때 새로 올린다
    throw err;
  });
}

async function write(e: MLCEngineInterface, text: string, style: Style, onText: (soFar: string, at: number, of: number) => void, stop: AbortSignal) {
  const { lead, parts } = partsOf(text);
  const bodies = parts.map((p) => p.keep ?? hole(p));
  const todo = parts.filter((p) => p.keep === null && memoOf(p)).length;
  let at = 0, ai = 0, of = 0;
  for (const [i, p] of parts.entries()) {
    if (p.keep !== null || !memoOf(p) || stop.aborted) continue;
    onText(assemble(lead, parts, bodies), ++at, todo);
    const done: string[] = [];
    for (const piece of piecesOf(p.lines)) {
      if (!piece.ai || stop.aborted) {
        done.push(piece.text);
        continue;
      }
      const chunks = await e.chat.completions.create({
        messages: messagesFor(style, p.head, piece.text),
        stream: true,
        temperature: 0, // 늘 가장 그럴듯한 말: 작은 모델이 지어낼 틈을 줄인다
        repetition_penalty: 1.05,
        max_tokens: Math.min(700, 60 + Math.round(piece.text.length * 1.5)),
        extra_body: { enable_thinking: false },
      });
      let out = "";
      for await (const c of chunks) {
        out += c.choices[0]?.delta?.content ?? "";
        bodies[i] = [...done, out].join("\n");
        onText(assemble(lead, parts, bodies), at, todo);
        if (stop.aborted) {
          await e.interruptGenerate();
          break;
        }
      }
      const c = checkPart(piece.text, out, style);
      done.push(c.text || piece.text);
      ai += c.ai;
      of += c.of;
    }
    bodies[i] = done.join("\n");
    onText(assemble(lead, parts, bodies), at, todo);
  }
  return { text: assemble(lead, parts, bodies), ai, of };
}

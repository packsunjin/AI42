/// <reference lib="webworker" />
// 글 쓰는 AI(lib/writer.ts)를 화면과 따로 돌린다
import { WebWorkerMLCEngineHandler } from "@mlc-ai/web-llm";

const handler = new WebWorkerMLCEngineHandler();
self.onmessage = (e: MessageEvent) => handler.onmessage(e);

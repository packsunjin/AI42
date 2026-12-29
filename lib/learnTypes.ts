/** 학습 표본 모양. 브라우저와 서버가 같이 쓴다 */
export const LEARN_VERSION = "2026-12"; // 방침(/privacy#learn)을 바꾸면 올린다

/** choice: ai 다듬은 대로, mine 내가 쓴 대로, edit 고쳐 씀 */
export type PolishSample = { kind: "polish"; rough: string; ai: string; choice: "ai" | "mine" | "edit"; final: string; model: string; doc: string; section: string };
/** 평가요소 질문에 답한 것 (dismissed: 답하지 않고 닫음) */
export type CriteriaSample = { kind: "criteria"; before: string; item: string; question: string; answer: string; after: string; dismissed: boolean };
export type LearnSample = PolishSample | CriteriaSample;

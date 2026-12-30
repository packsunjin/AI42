// 선생님 세특 쓰기의 조각 (서버 lib/teacherSeteuk.ts 와 화면이 같이 쓴다)
import type { PieceKind } from "./recordFit";

export type SeteukKind = "topic" | "motive" | "did" | "claim" | "lab" | "numbers" | "talk" | "feedback" | "peer" | "learned" | "next";
export type SeteukPiece = {
  id: string;
  kind: SeteukKind;
  fit: PieceKind; // 바이트 맞추기(lib/recordFit.ts)에서 쓸 무게
  source: string; // 보고서 제목
  text: string; // 관찰 말투 (~함)
  proof: string; // 무엇에서 나왔는지
  own: boolean; // 학생이 직접 쓴 문장에서 왔는지 (아니면 활동 기록으로 지은 문장)
  on: boolean;
};
export type SeteukStudent = { id: number; name: string; team: string; career: string; pieces: SeteukPiece[] };

export const SETEUK_NAME: Record<SeteukKind, string> = {
  topic: "주제",
  motive: "동기",
  did: "한 일",
  claim: "맡은 칸",
  lab: "실험 기록",
  numbers: "수치·근거",
  talk: "발표",
  feedback: "피드백 반영",
  peer: "친구 읽기",
  learned: "배운 점",
  next: "후속 탐구",
};

// 피드백 반영 (lib/feedbackTrack.ts) 화면과 서버가 같이 쓰는 모양

/** open 아직 / done 반영함 / skip 안 할래요 / auto 글이 바뀌어서 반영으로 본 것 */
export type FbState = "open" | "done" | "skip" | "auto";

export type FbItem = {
  id: number;
  who: string;
  teacher: boolean;
  quote: string;
  body: string;
  at: string;
  state: FbState;
  reason: string;
  before: string; // 댓글을 처음 봤을 때 그 자리 글
  now: string; // 지금 그 자리 글
  changed: boolean;
};

export type FbSummary = { total: number; done: number; skip: number; items: FbItem[] };

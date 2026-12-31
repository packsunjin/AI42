// 친구 읽기의 의견 종류 (화면과 서버가 같이 쓴다)
export const PEER_KINDS = {
  ask: { label: "질문", prompt: "왜 그렇게 생각했어?" },
  proof: { label: "근거 요청", prompt: "숫자가 있으면 좋겠어" },
  good: { label: "칭찬", prompt: "이 부분 좋아" },
  own: { label: "내 말", prompt: "" },
} as const;
export type PeerKind = keyof typeof PEER_KINDS;
export const PEER_CARDS: Exclude<PeerKind, "own">[] = ["ask", "proof", "good"];

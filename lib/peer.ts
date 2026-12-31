import "server-only";
import { all } from "./db";
import { listMembers } from "./teams";

/*
 * 서로 평가 (동료 평가, 자기 평가). 학생은 모둠원마다(나도) 세 가지를 1~3으로 고르고 한 줄을 남긴다.
 * 모둠원끼리는 서로의 평가를 볼 수 없고, 선생님만 누가 무엇을 줬는지 본다.
 */
export const PEER_ASKS: [string, string][] = [
  ["맡은 일", "맡은 일을 끝까지 했나요?"],
  ["같이 하기", "의견을 내고 같이 했나요?"],
  ["글·자료", "글이나 자료에 보탰나요?"],
];
export const PEER_SCORES = ["", "아쉬워요", "했어요", "많이 했어요"];

type Row = { from_id: number; to_id: number; a: number; b: number; c: number; note: string; at: string };

/** 지금 모둠에 있는 학생끼리 낸 평가 (나간 사람 것은 빼고) */
export function peerRows(teamId: number) {
  const ids = new Set(listMembers(teamId).filter((m) => m.role !== "teacher").map((m) => m.id));
  return all<Row>(
    "SELECT from_id, to_id, a, b, c, note, datetime(updated_at, '+9 hours') at FROM peer_reviews WHERE team_id = ? ORDER BY from_id, to_id",
    teamId,
  ).filter((r) => ids.has(r.from_id) && ids.has(r.to_id));
}

/** 내가 낸 평가: 받는 사람 → 점수 셋과 한 줄 */
export function myPeer(teamId: number, userId: number) {
  const rows = peerRows(teamId).filter((r) => r.from_id === userId);
  return { at: rows.map((r) => r.at).sort().pop() ?? null, of: new Map(rows.map((r) => [r.to_id, { s: [r.a, r.b, r.c], note: r.note }])) };
}

export type PeerLine = {
  id: number;
  name: string;
  avg: (number | null)[]; // 동료가 준 점수 평균 (나 빼고)
  self: number[] | null;
  selfNote: string;
  got: { from: string; s: number[]; note: string }[]; // 동료가 준 것 하나하나
  gap: boolean; // 자기 평가가 동료 평균보다 1점 넘게 높다
};

/** 선생님이 보는 결과. 낸 사람 수와 아직 안 낸 사람 이름도 */
export function peerReport(teamId: number) {
  const people = listMembers(teamId).filter((m) => m.role !== "teacher");
  const rows = peerRows(teamId);
  const name = new Map(people.map((m) => [m.id, m.name]));
  const gave = new Set(rows.map((r) => r.from_id));
  const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  const lines: PeerLine[] = people.map((m) => {
    const mine = rows.filter((r) => r.to_id === m.id);
    const peers = mine.filter((r) => r.from_id !== m.id);
    const own = mine.find((r) => r.from_id === m.id);
    const avg = [0, 1, 2].map((k) => mean(peers.map((r) => [r.a, r.b, r.c][k])));
    const self = own ? [own.a, own.b, own.c] : null;
    const all3 = mean(avg.filter((v): v is number => v !== null));
    return {
      id: m.id,
      name: m.name,
      avg,
      self,
      selfNote: own?.note ?? "",
      got: peers.map((r) => ({ from: name.get(r.from_id) ?? "", s: [r.a, r.b, r.c], note: r.note })),
      gap: !!self && all3 !== null && mean(self)! - all3 > 1,
    };
  });
  return { lines, total: people.length, gave: gave.size, missing: people.filter((m) => !gave.has(m.id)).map((m) => ({ id: m.id, name: m.name })) };
}

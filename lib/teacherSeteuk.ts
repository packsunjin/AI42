import "server-only";
import { all, get } from "./db";
import { listDocs } from "./docs";
import { deckOfDoc } from "./deckStore";
import { fitJosa } from "./josa";
import { PEER_KINDS, type PeerKind } from "./peerRead"; // peer_reads 표도 여기서 만든다
import type { PieceKind } from "./recordFit";
import { labLine } from "./recordFitData";
import { claimsOf } from "./sectionClaimDb";
import { SLOTS, myPart, summaryOf } from "./summary";
import { toObserved } from "./teacherDraft";
import { listMembers } from "./teams";

/*
 * 선생님 세특 초안 (/classes/[id]/seteuk). 학생마다 그 학생이 남긴 기록만으로 조각을 만든다:
 * 직접 쓴 문장(활동 요약 칸 규칙, lib/summary.ts), 맡은 칸, 실험 일지, 발표, 피드백 반영, 친구 읽기.
 * 조각마다 근거(proof)를 붙여 화면에서 근거 있는 문장을 표시한다. 읽기만 한다.
 */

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
const FIT: Record<SeteukKind, PieceKind> = {
  topic: "motive",
  motive: "motive",
  did: "did",
  claim: "did",
  lab: "lab",
  numbers: "numbers",
  talk: "did",
  feedback: "learned",
  peer: "did",
  learned: "learned",
  next: "next",
};
const ORDER: SeteukKind[] = ["topic", "motive", "did", "claim", "lab", "numbers", "talk", "feedback", "peer", "learned", "next"];

const observed = (text: string) =>
  text
    .split(/(?<=[.!?。])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.replace(/\s/g, "").length >= 6)
    .map(toObserved)
    .join(" ");

/** 학생 이름은 빼고, 다른 모둠원 이름은 '모둠원'으로 */
function scrub(text: string, self: string, others: string[]) {
  let t = text;
  for (const n of others.filter((n) => n && n !== self)) t = t.split(n).join("모둠원");
  if (self) t = t.split(self).join("").replace(/\s{2,}/g, " ");
  return t.replace(/^[\s,]+/, "").trim();
}

type Fb = { n: number; teacher: number };

export function classSeteuk(classId: number): SeteukStudent[] {
  const teams = all<{ id: number; name: string }>("SELECT id, name FROM teams WHERE class_id = ? ORDER BY name", classId);
  const by = new Map<number, SeteukStudent>();
  for (const t of teams) {
    const members = listMembers(t.id);
    const names = members.map((m) => m.name);
    const docs = listDocs(t.id);
    for (const m of members.filter((x) => x.role !== "teacher")) {
      const career = get<{ career: string }>("SELECT career FROM users WHERE id = ?", m.id)?.career?.trim().slice(0, 30) ?? "";
      const st = by.get(m.id) ?? { id: m.id, name: m.name, team: t.name, career, pieces: [] };
      if (!by.has(m.id)) by.set(m.id, st);
      else if (!st.team.split(", ").includes(t.name)) st.team += `, ${t.name}`;
      const ranked = docs
        .map((d) => ({ d, chars: myPart(d.id, m.id).chars, claims: claimsOf(d.id).filter((c) => c.id === m.id) }))
        .sort((a, b) => b.chars - a.chars);
      ranked.forEach(({ d, chars, claims }, k) => {
        const first = k === 0;
        const add = (kind: SeteukKind, text: string, proof: string, own: boolean, on = first) => {
          const clean = scrub(text, m.name, names);
          if (clean.replace(/\s/g, "").length >= 6) st.pieces.push({ id: `${d.id}:${kind}`, kind, fit: FIT[kind], source: d.title, text: clean, proof, own, on });
        };
        const title = d.title.trim();
        const lab = labLine(d.id, m.id);
        const deck = deckOfDoc(d.id);
        const talks = (deck?.slides ?? []).filter((s) => s.who && s.who.split(/[\s,·]+/).includes(m.name));
        const answers = get<{ n: number }>("SELECT COUNT(*) n FROM talk_questions WHERE doc_id = ? AND answered_by = ? AND answer != ''", d.id, m.id)?.n ?? 0;
        const fb = get<Fb>(
          `SELECT COUNT(*) n, COALESCE(SUM(EXISTS(SELECT 1 FROM team_members tm WHERE tm.team_id = ? AND tm.user_id = c.user_id AND tm.role = 'teacher')), 0) teacher
           FROM feedback_track f JOIN comments c ON c.id = f.comment_id WHERE f.doc_id = ? AND f.state = 'done' AND f.decided_by = ?`,
          t.id,
          d.id,
          m.id,
        ) ?? { n: 0, teacher: 0 };
        const reads = all<{ kind: PeerKind; n: number }>("SELECT kind, COUNT(*) n FROM peer_reads WHERE doc_id = ? AND user_id = ? GROUP BY kind", d.id, m.id);
        if (chars < 15 && !claims.length && !lab && !talks.length && !answers && !fb.n && !reads.length) return;

        add("topic", `‘${title}’${fitJosa(title, "을")} 주제로 한 모둠 탐구에 참여함.`, `${title} 보고서에 직접 쓴 글 ${chars.toLocaleString()}자`, false, first || chars >= 200);
        if (chars >= 15) {
          const s = summaryOf(d, m.id).slots;
          for (const slot of SLOTS) {
            const kind = slot.id as SeteukKind;
            add(kind, observed(s[slot.id]), kind === "did" ? "학생이 쓴 글, 끝낸 할 일" : "학생이 쓴 문장", true, first || kind === "numbers");
          }
        }
        const mine = new Set(myPart(d.id, m.id).titles);
        const cells = claims.map((c) => c.cell.replace(/^#{1,3}\s*/, "").replace(/^\(?\d{1,2}[.)]\s*/, "").trim()).filter((c) => c && !mine.has(c));
        if (cells.length) add("claim", `${cells.slice(0, 4).join(", ")} 부분을 맡아 작성함.`, `칸 맡기 ${cells.length}칸`, false);
        if (lab) add("lab", lab, "실험 일지", false, true);
        if (talks.length || answers) {
          const tt = [...new Set(talks.map((s) => s.title.trim()).filter(Boolean))].slice(0, 3);
          const say = [
            tt.length ? `발표에서 ${tt.map((x) => `‘${x}’`).join(", ")} 부분을 맡아 설명함.` : "",
            answers ? `청중 질문 ${answers}개에 직접 답함.` : "",
          ]
            .filter(Boolean)
            .join(" ");
          add("talk", say, [talks.length ? `발표 ${talks.length}장` : "", answers ? `질문 답 ${answers}개` : ""].filter(Boolean).join(", "), false, true);
        }
        if (fb.n) {
          const who = fb.teacher === fb.n ? "교사" : fb.teacher ? "교사와 모둠원" : "모둠원";
          add("feedback", `${who}의 피드백 ${fb.n}건을 받아들여 보고서를 고쳐 씀.`, `피드백 반영 ${fb.n}건`, false, true);
        }
        if (reads.length) {
          const n = reads.reduce((a, r) => a + r.n, 0);
          const kinds = reads
            .filter((r) => r.kind !== "own" && PEER_KINDS[r.kind])
            .map((r) => `${PEER_KINDS[r.kind].label} ${r.n}개`);
          add("peer", `모둠원의 보고서를 읽고 ${kinds.length ? kinds.join(", ") : `의견 ${n}개`}를 남김.`, `친구 읽기 의견 ${n}개`, false, true);
        }
      });
      // 같은 보고서 안에서는 동기, 과정, 배운 점, 후속 탐구 차례로
      const docOrder = [...new Set(st.pieces.map((p) => p.id.split(":")[0]))];
      const rank = (p: SeteukPiece) => docOrder.indexOf(p.id.split(":")[0]) * 20 + ORDER.indexOf(p.kind);
      st.pieces.sort((a, b) => rank(a) - rank(b));
    }
  }
  return [...by.values()];
}

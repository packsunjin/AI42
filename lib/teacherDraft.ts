// 세특 초안 도우미 (선생님). 학생의 활동 요약 칸, 끝낸 일, 서로 평가로 관찰 기록 초안을 규칙으로 짓는다 (AI 없음).
// 화면에서 길이를 바꿔 다시 지으려고 서버 없이 도는 순수 함수만 둔다.
import type { SlotId } from "./summary";
import { fitJosa, jong } from "./josa";

export type NoteFacts = {
  id: number;
  name: string;
  team: string;
  career: string;
  docs: { title: string; slots: Record<SlotId, string> }[];
  tasks: string[];
  peer: { avg: (number | null)[]; notes: string[] } | null;
};

const withJong = (ch: string, j: number) => String.fromCharCode(ch.charCodeAt(0) - (ch.charCodeAt(0) - 0xac00) % 28 + j);

/** 학생 말투 문장 하나를 "~함", "~음" 관찰 말투로 */
export function toObserved(s: string): string {
  let t = s.trim().replace(/^[-*•·]\s*/, "").replace(/[.!?。\s]+$/, "");
  if (!t) return "";
  t = t
    .replace(/^(나는|내가|저는|제가)\s+/, "")
    .replace(/(?<![가-힣])(나는|내가|저는|제가)\s+/g, "")
    .replace(/우리\s*모둠(은|이|에서는)\s*/g, "모둠원과 함께 ")
    .replace(/(?<![가-힣])우리(?:는|가)?\s+/g, "")
    .replace(/칸을 맡아 썼다$/, "부분을 맡아 작성함")
    .replace(/맡아 끝냈다$/, "맡아 완수함");
  const rules: [RegExp, string | ((m: string, ...g: string[]) => string)][] = [
    [/(함|음|임|됨|짐|봄|옴|줌|씀)$/, (m) => m],
    [/(?:하였|했)(?:다|습니다|어요|어|음)$/, "함"],
    [/(?:되었|됐)(?:다|습니다|어요|음)$/, "됨"],
    [/(?:합니다|해요|한다)$/, "함"],
    [/(?:됩니다|돼요|된다)$/, "됨"],
    [/(?<=[가-힣])이다$/, "임"],
    [/(?<=[가-힣])(?:는다|습니다)$/, "음"],
    [/([가-힣])니다$/, (_m, c) => (jong(c) === 17 ? withJong(c, 16) : c + "음")],
    [/([가-힣])다$/, (_m, c) => (jong(c) === 0 ? withJong(c, 16) : jong(c) === 4 ? withJong(c, 16) : jong(c) === 8 ? withJong(c, 10) : c + "음")],
    [/([가-힣])(?:어요|아요)$/, (_m, c) => c + "음"],
  ];
  for (const [re, to] of rules)
    if (re.test(t)) {
      t = typeof to === "string" ? t.replace(re, to) : t.replace(re, to as (m: string, ...g: string[]) => string);
      break;
    }
  return t + ".";
}

const sentences = (text: string) =>
  text
    .split(/(?<=[.!?。])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.replace(/\s/g, "").length >= 6);

const PEER_SAY = ["맡은 일을 끝까지 책임지고 해내는 성실함을 보임", "의견을 적극적으로 내며 모둠원과 협력하는 태도를 보임", "보고서와 자료 준비에 꾸준히 기여함"];

/** 관찰 기록 초안. limit: 공백 포함 글자 수. 넘으면 덜 중요한 문장부터 뺀다 */
export function draftNote(f: NoteFacts, limit = 500): string {
  const parts: { text: string; pri: number }[] = [];
  const add = (text: string, pri: number) => text && parts.push({ text, pri });
  const obs = (text: string, pri: number, n = 3) => sentences(text).slice(0, n).forEach((s, i) => add(toObserved(s), pri + i * 0.1));
  f.docs.forEach((d, k) => {
    const lo = k * 10; // 두 번째 보고서부터는 덜 중요
    const title = d.title.trim();
    add(`‘${title}’${fitJosa(title, "을")} 주제로 한 모둠 탐구에 참여함.`, lo + 1);
    obs(d.slots.motive, lo + 5, 1);
    obs(d.slots.did, lo + 2);
    obs(d.slots.numbers, lo + 3, 2);
    obs(d.slots.learned, lo + 4, 2);
    obs(d.slots.next, lo + 6, 1);
    if (k === 0 && f.career && d.slots.next.trim()) add(`희망 분야인 ${f.career}${fitJosa(f.career, "와")} 이어지는 후속 탐구 의지를 보임.`, 7);
  });
  const said = parts.map((p) => p.text).join(" ");
  const extra = f.tasks.filter((t) => !said.includes(t)).slice(0, 3);
  if (extra.length) add(`모둠에서 ${extra.join(", ")}${fitJosa(extra[extra.length - 1], "을")} 맡아 완수함.`, 8);
  if (f.peer) {
    const good = PEER_SAY.filter((_, i) => (f.peer!.avg[i] ?? 0) >= 2.5);
    if (good.length) add(`모둠 활동에서 ${good.map((g, i) => (i < good.length - 1 ? g.replace(/함$/, "하고").replace(/보임$/, "보이고") : g)).join(", ")}.`, 9);
  }
  if (!parts.length) return "";
  const keep = parts.map((p, i) => ({ ...p, i }));
  const len = () => keep.map((p) => p.text).join(" ").length;
  while (keep.length > 1 && len() > limit) {
    const worst = keep.reduce((a, b) => (b.pri > a.pri ? b : a));
    keep.splice(keep.indexOf(worst), 1);
  }
  let out = keep.map((p) => p.text).join(" ");
  if (out.length > limit) out = out.slice(0, limit).replace(/\s\S*$/, "") + ".";
  return out;
}

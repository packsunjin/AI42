import { z } from "zod";
import { standardOf, updatedLabel } from "./standards";

/*
 * 빈 곳 찾기에서 AI가 하는 일은 둘뿐이다: 더 묻기(ask), 학생이 한 답을 문장에 잇기(weave).
 * 글을 대신 쓰지 않는다. 브라우저(내 키)와 서버(모둠 패스) 둘 다 이것을 쓴다.
 */
export type WeaveItem = { quote: string; place: string; ask: string; answer: string };
export type GapRequest = { mode: "ask"; asked: string[] } | { mode: "weave"; items: WeaveItem[] };

const Questions = z.object({
  questions: z.array(z.object({ quote: z.string(), ask: z.string(), hint: z.string() })),
});
const Woven = z.object({ sentences: z.array(z.object({ n: z.number(), text: z.string() })) });
export type QuestionsT = z.infer<typeof Questions>;
export type WovenT = z.infer<typeof Woven>;

const about = (kind: string) => {
  const s = standardOf(kind);
  return `이 문서는 "${s.label}"입니다. ${s.ai} (${updatedLabel()} 기준)`;
};

const askSystem = (kind: string) => `당신은 고등학생 모둠의 보고서 초안을 읽고, 그 모둠만 답할 수 있는 것을 묻는 AI입니다 (빈 곳 찾기).
초안은 AI가 쓴 것일 수 있어서, 실제로 한 일과 다르거나 빠진 것이 있을 수 있습니다.
${about(kind)}

규칙:
- 글을 고치거나 새로 쓰지 말고 질문만 하세요.
- quote 는 문서에 있는 문장 하나를 한 글자도 바꾸지 않고 옮긴 것이고, 문서에 딱 한 번만 나와야 합니다.
- ask 는 친구가 묻듯 짧은 반말 질문 하나. 학생이 한마디로 답할 수 있어야 합니다.
- hint 는 "예: "로 시작하는 짧은 답의 보기. 이 글의 실제 결과처럼 보이는 값은 쓰지 마세요.
- 먼저 볼 것: 서로 안 맞는 숫자, 비교할 대상이 없는 실험, 결과에서 바로 나오지 않는 결론, 학생이 말로 설명하기 어려워 보이는 낱말.
- 이미 물은 질문은 빼세요. 중요한 것부터 많아야 6개. 물을 것이 없으면 빈 목록을 돌려주세요.`;

const weaveSystem = (kind: string) => `당신은 학생이 짧게 답한 말을 보고서 문장에 이어 주는 AI입니다 (답 잇기).
${about(kind)}

번호마다 원래 문장(quote), 질문(ask), 학생의 답(answer)이 있습니다. 답이 들어간 새 문장을 번호(n)마다 하나씩 text 로 돌려주세요.

규칙:
- 학생이 답한 것만 넣으세요. 말하지 않은 사실, 숫자, 까닭, 느낌, 직업, 책 이름을 절대 더하지 마세요.
- 원래 문장에 있던 사실은 지우지 마세요. 누구나 쓸 수 있는 말뿐인 문장은 답으로 바꿔도 됩니다.
- quote 가 비어 있으면 place 칸에 새로 넣을 문장을 답만 가지고 쓰세요.
- 욕, 줄임말, 맞춤법은 바르게 고치고, 말끝은 문서의 다른 문장과 같게 하세요.
- 짧게. 한 문장이면 되고 많아야 두 문장입니다.`;

/** 물어볼 것 하나를 Claude 에게 보낼 모양으로 */
export function gapPrompt(kind: string, title: string, text: string, r: GapRequest) {
  const doc = `<document title="${title}">\n${text.slice(0, 60000)}\n</document>\n\n`;
  return r.mode === "ask"
    ? { schema: Questions, system: askSystem(kind), content: `${doc}이미 물은 질문:\n${r.asked.map((a) => `- ${a}`).join("\n") || "(없음)"}` }
    : { schema: Woven, system: weaveSystem(kind), content: doc + JSON.stringify(r.items.map((x, n) => ({ n, ...x })), null, 1) };
}

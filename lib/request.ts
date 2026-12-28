import { OURS, sections } from "./docView";
import { countText } from "./neis";
import { standardOf } from "./standards";
import type { Ask } from "./viva";

/*
 * 쓰던 AI(챗GPT, 제미나이, 클로드 …)에 붙여 넣을 부탁글.
 * 학생이 적은 것만 재료로 주고, 모르는 것은 지어내지 말고 [ ]로 비워 두라고 한다. 비워 둔 곳은 빈 곳 찾기가 다시 묻는다.
 */

export type Job = "draft" | "polish" | "fit";
export const JOBS: { id: Job; label: string; say: string }[] = [
  { id: "draft", label: "초안 쓰기", say: "지금 글에 적힌 것만 재료로 줘요. 모르는 건 빈칸으로 두라고 부탁해요." },
  { id: "polish", label: "말 다듬기", say: "내용은 그대로 두고 말만 자연스럽게 고쳐 달라고 부탁해요." },
  { id: "fit", label: "길이 맞추기", say: "숫자와 직접 한 일은 남기고 길이만 맞춰 달라고 부탁해요." },
];
export const AIS = ["챗GPT", "제미나이", "클로드", "뤼튼", "퍼플렉시티", "코파일럿", "다른 AI"];
/** 이 기기에서 도는 글 쓰는 AI (lib/writer.ts) */
export const LOCAL_AI = "글자리 AI";

/** 아직 아무것도 안 쓴 글인지 (양식만 있어도) */
export function isBlank(text: string): boolean {
  const secs = sections(text);
  return text.split("\n").slice(0, secs[0]?.line).every((l) => !l.trim()) && secs.every((s) => !s.chars || OURS.test(s.title));
}

/** 생기부에 옮겨 적는 글: 말끝이 ~함, ~음 */
export const RECORDS = ["setuk", "autonomy", "club", "career", "behavior"];
const name = (kind: string, title: string) => `\n제목: ${title}${kind === "free" ? "" : `\n종류: ${standardOf(kind).label}`}`;
const list = (xs: string[]) => xs.map((x, i) => `${i + 1}. ${x}`).join("\n");

const SHAPE = [
  "소제목은 한 글자도 바꾸지 말고 순서도 그대로 써.",
  "표와 [표], [그래프: …], [사진: …]으로 시작하는 줄은 그대로 둬.",
  "굵은 글씨, 이모지, 인사말, 설명 없이 글만 줘.",
];

/** 소제목마다 그 아래 글. empty: 비어 있는 칸에 대신 적을 말 */
function body(text: string, empty: string): string {
  const lines = text.split("\n");
  const secs = sections(text);
  if (!secs.length) return text.trim();
  const out = [lines.slice(0, secs[0].line).join("\n").trim()];
  secs.forEach((s, i) => {
    if (OURS.test(s.title)) return;
    const own = lines.slice(s.line + 1, secs[i + 1]?.line ?? lines.length).join("\n").trim();
    if (!own && (!empty || /참고|출처/.test(s.title))) return; // 출처가 없으면 만들어 내지 않게 칸도 안 보여 준다
    out.push(`${lines[s.line].trim()}\n${own || empty}`);
  });
  return out.filter(Boolean).join("\n\n");
}

/** 지금 길이와 맞출 길이. 정해진 것이 없으면 빈 목록 */
export function lengths(text: string, bytes: number): string[] {
  const n = countText(text).bytes;
  return [
    ...sections(text)
      .filter((s) => s.limit && s.all > 0 && (s.all > s.limit.max || s.all < s.limit.min))
      .map((s) => `${s.title}: 지금 ${s.all}자 → ${s.all > s.limit!.max ? `${s.limit!.max}자 이하` : `${s.limit!.min}자 이상`}`),
    ...(bytes && n > bytes ? [`전체: 지금 ${n.toLocaleString()}바이트 → ${bytes.toLocaleString()}바이트 이하 (한글 한 글자가 3바이트, 한글만 쓰면 ${Math.floor(bytes / 3)}자)`] : []),
  ];
}

export function requestOf({ job, kind, title, text, more = "", bytes = 0, chars = 0, rubric = [] }: {
  job: Job;
  kind: string;
  title: string;
  text: string;
  more?: string; // 더 넣을 재료나 부탁
  bytes?: number; // 생기부 한도
  chars?: number; // 학생이 정한 전체 글자 수
  rubric?: string[]; // 선생님 채점 기준 (lib/rubric.ts)
}): string {
  const s = standardOf(kind);
  const say = RECORDS.includes(kind) ? '말끝은 "~함", "~음"으로 맞춰.' : '말끝은 "~했다"로 맞춰.';
  const extra = more.trim();
  const about = (kind === "free" ? "" : `\n\n[이 글에서 중요한 것]\n${s.ai}`) +
    (rubric.length ? `\n\n[선생님 채점 기준] 기준마다 글에서 드러나게 써. 재료에 없는 기준은 지어내지 말고 [ ]로 비워 둬.\n${rubric.map((r) => `- ${r}`).join("\n")}` : "");
  if (job === "draft") {
    const size = [
      ...sections(text).filter((x) => x.limit && !OURS.test(x.title)).map((x) => `${x.title}: 소제목에 적힌 글자 수를 지켜.`),
      ...(chars ? [`전체 ${chars}자쯤으로 써.`] : bytes ? [`전체 ${bytes.toLocaleString()}바이트(한글 ${Math.floor(bytes / 3)}자)를 넘기지 마.`] : []),
    ];
    return `나는 고등학생이고 아래 글을 쓰고 있어. 내가 실제로 한 일을 [재료]에 적었어. 이것만 가지고 소제목 순서대로 글을 써 줘.
${name(kind, title)}

[꼭 지킬 것]
${list([
  "재료에 없는 숫자, 실험, 설문, 책, 사이트, 사람, 느낀 점을 지어내지 마.",
  "더 있어야 하는 내용은 쓰지 말고, 그 자리에 [몇 번 반복했는지]처럼 무엇이 필요한지 대괄호로 적어 둬. 내가 채울게.",
  "출처는 재료에 적힌 것만 써. 새로 만들지 마.",
  "진로나 직업은 내가 적은 말보다 좁히거나 바꾸지 마.",
  '"뜻깊은 시간이었다", "꾸준히 노력하겠다"처럼 누가 써도 똑같은 문장은 쓰지 마.',
  "내가 말로 설명할 수 있게 쉬운 말로 써.",
  say,
  ...SHAPE,
  ...size,
])}${about}

[재료]
${body(text, "(재료 없음)") || "(아직 없음)"}${extra ? `\n\n[더 있는 재료와 부탁]\n${extra}` : ""}`;
  }
  const same = [
    "숫자, 횟수, 이름, 출처, 내가 한 일은 하나도 바꾸지 마.",
    "새로운 사실이나 까닭, 느낀 점을 더하지 마.",
    "[ ]로 비워 둔 곳은 그대로 둬.",
    ...(rubric.length ? [`선생님 채점 기준(${rubric.map((r) => r.split(":")[0]).join(", ").slice(0, 120)})에 해당하는 내용은 줄이거나 빼지 마.`] : []),
  ];
  if (job === "polish")
    return `고등학생인 내가 쓴 글이야. 내용은 그대로 두고 말만 자연스럽게 다듬어 줘.
${name(kind, title)}

[꼭 지킬 것]
${list([...same, "되풀이되는 말은 한 번만 남기고, 긴 문장은 둘로 나눠.", "어려운 말은 고등학생이 말로 설명할 수 있는 쉬운 말로 바꿔.", say, ...SHAPE])}${extra ? `\n\n[더 부탁하는 것]\n${extra}` : ""}

[글]
${body(text, "")}`;
  const goal = [...lengths(text, bytes), ...(chars ? [`전체: 지금 ${countText(text).chars}자 → ${chars}자쯤`] : [])];
  return `고등학생인 내가 쓴 글이야. 내용은 그대로 두고 길이만 맞춰 줘.
${name(kind, title)}

[맞출 길이] (띄어쓰기도 한 글자로 세)
${goal.map((g) => `- ${g}`).join("\n") || "- 지금보다 조금 짧게"}

[꼭 지킬 것]
${list([
  ...same,
  "줄일 때는 누가 써도 똑같은 문장과 되풀이되는 말부터 빼. 숫자와 내가 직접 한 일은 남겨.",
  "늘릴 때는 지어내지 말고, 무엇을 더 쓰면 좋은지 그 자리에 [ ]로 적어 둬. 내가 채울게.",
  "길이가 맞는 칸은 건드리지 마.",
  say,
  ...SHAPE,
])}${extra ? `\n\n[더 부탁하는 것]\n${extra}` : ""}

[글]
${body(text, "")}`;
}

/** 말하기(음성 대화)가 되는 AI에게 선생님 역할을 부탁하는 글 */
export function teacherOf({ kind, title, text, asks }: { kind: string; title: string; text: string; asks: Pick<Ask, "q">[] }): string {
  return `너는 고등학교 선생님이고 나는 학생이야. 내가 낸 글을 정말 이해하고 썼는지 말로 물어봐 줘.
${name(kind, title)}

[꼭 지킬 것]
${list([
  "한 번에 하나씩만 묻고 내 답을 기다려. 질문은 짧게 해.",
  "글에 있는 내용만 물어봐. 아래 [질문]에서 먼저 고르고, 내 답이 모자라면 한 번만 더 파고들어.",
  "내가 답하면 글과 다른 점이나 빠뜨린 점만 한두 문장으로 알려 줘. 정답을 길게 설명하지 마.",
  "모르겠다고 하면 답을 말하지 말고, 글의 어느 부분을 다시 보면 되는지 알려 줘.",
  "다섯 개를 묻고 나면 잘 말한 것 하나와 다시 볼 것 하나만 말해 줘.",
])}

[질문]
${asks.map((a) => `- ${a.q}`).join("\n")}

[글]
${body(text, "")}`;
}

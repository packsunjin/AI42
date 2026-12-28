import { withoutMarkers } from "./blocks";
import { headingLines } from "./docView";
import { KINDS } from "./templates";

/**
 * 문서에서 많이 나온 낱말을 센다. 형태소 분석기 없이 조사·어미를 떼는 간단한 방식.
 * "미세플라스틱이", "미세플라스틱을" → "미세플라스틱"
 */
const JOSA = [
  "으로부터", "에서부터", "에게서", "으로써", "으로서", "이라는", "에서는", "에서도", "에게는", "으로는", "이라고",
  "라는", "에서", "에게", "까지", "부터", "처럼", "보다", "으로", "이랑", "이나", "에는", "에도", "와의", "과의", "들이", "들을", "들의", "들은", "마다", "별로", "별",
  "은", "는", "이", "가", "을", "를", "에", "의", "로", "와", "과", "도", "만", "랑", "나", "들",
];
const EOMI = [
  "하였으며", "하였다", "했으며", "하면서", "하였고", "되었다", "시켰다", "했는데", "한다는",
  "하다", "했다", "한다", "하는", "하여", "하고", "해서", "했고", "하기", "하며", "하게", "했던", "되어", "되는", "된다", "시킴", "시켜",
  "함", "됨", "한", "된", "해", "할", "될", // 분해할 → 분해
];
const STOP = new Set(
  (
    "그리고 그래서 하지만 그러나 또한 또는 그런데 따라서 통해 대해 대한 위해 위한 관련 관한 경우 정도 때문 이번 다음 이후 이전 얼마 얼마나 " +
    "우리 저희 자신 이것 그것 저것 여기 거기 무엇 어떤 어떻게 누가 누구 모든 각각 서로 가장 매우 많이 조금 더욱 아주 정말 " +
    "있다 없다 있는 없는 있음 없음 같은 같이 같다 하다 되다 이다 아니 이상 이하 사용 활용 진행 내용 부분 생각 결과 방법 " +
    "보다 따라 따른 의한 보고 미치 위쪽 아래쪽 싶다 하여 중요 필요 다양 " +
    "자라 없이 똑같이 같이 깨끗이 가까이 새로 표로 표에 자로 않음 않은 않고 않아 않게 되어 동안 달리 따로 함께 " +
    "싶음 싶어 싶은 하나 어디 무슨 어느 까닭 본인 한마디 " +
    "the and for with that this from are was were have has"
  ).split(" "),
);
/** 인사말, "저는" 같은 말, 뜻 없이 붙는 말 */
const CHAT = new Set(
  (
    "저는 저도 저의 저를 저만 제가 저와 나는 나도 나의 나를 내가 나와 너는 네가 이는 그는 " +
    "안녕 안녕하세 안녕하십 여러분 감사 고맙 반갑 죄송 이름 저희들 우리들 " +
    "먼저 우선 그럼 이제 지금 오늘 어제 내일 바로 다시 계속 항상 거의 약간 일단 만약 혹시 비록 및 " +
    "것이 것은 것을 것도 것과 거의 수가 수도 점이 점을 점은 때는 때에 뿐만 만큼 모두 전부 다른 여러 새로운 이런 그런 저런 이러한 그러한 " +
    "학년 때문에 통하 대하 위하 관하 의하 인하 좋아 가능 " +
    "ㅋㅋ ㅎㅎ"
  ).split(" "),
);
/** 보고서마다 나오는 말 (조사, 인터넷, 탐구, 결과…): 무엇을 탐구했는지 알려 주지 않으니 키워드가 아니다. 직접 고른 목록 */
const GENERIC = new Set(
  (
    "조사 인터넷 검색 자료 사이트 블로그 유튜브 네이버 구글 영상 기사 뉴스 출처 참고 참고자료 정보 웹사이트 홈페이지 " +
    "활동 수업 시간 과정 생각 이유 경우 사람 사람들 주제 탐구 보고서 발표 모둠 모둠원 친구 친구들 선생님 학생 학생들 학교 " +
    "수행평가 세특 과제 숙제 계기 궁금증 궁금 관심 흥미 노력 기회 경험 이해 설명 정리 확인 시작 마무리 처음 마지막 " +
    "문제 질문 대답 의견 느낌 마음 가지 측면 바탕 위주 대상 목적 목표 계획 준비 단계 순서 기간 하루 오전 오후 " +
    "사실 자체 실제 직접 주로 특히 역시 대부분 일부 전체 모습 상황 상태 부족 문장 단어 소제목 예시 공부 탐색 번째 이용 " +
    "일주일 이틀 한달 일년 하루 매일 요즘 최근 나중 앞으로 한쪽 이야기 아침 저녁 한계 평소 일정 " +
    "알게 배운 배움 느낀 깨달음 알아보기 찾아보기 해결 시도 도움 사용법 방식 형태 개념 주변 일상 생활 사회 우리나라"
  ).split(" "),
);
/** 뜻은 있지만 어디에나 나오는 말: 앞말과 붙어 나오면 같이 ("온도 변화"), 혼자면 뒤로 */
const WEAK = new Set("변화 차이 영향 관계 비교 실험 분석 연구 측정 관찰 효과 원인 특징 종류 역할 기능 원리 현상 가설 조건 변인 그래프 결론 서론 본론 이론 실생활".split(" "));
/** "한 거", "할 것" 을 붙여 쓴 말 (한거, 조사한것, 하는거) */
const THING = /^(그|이|저|뭔|어떤|무슨|본|볼|쓴|쓸|간|갈|온|올|준|줄|산|살)(거|건|걸|게|것)$|(한|할|된|될|하는|되는|했던|하던|은|던)(거|건|걸|게|것)$/;

/** 존댓말 끝: "탐구했습니다" → 탐구, "학생입니다" → 학생, "안녕하세요" → 안녕 */
const POLITE =
  /(하였습니다|되었습니다|시켰습니다|했습니다|됐습니다|이었습니다|였습니다|습니다|합니다|됩니다|입니다|습니까|입니까|합니까|하십시오|하세요|이에요|예요|했어요|됐어요|해요|돼요|네요|세요|어요|아요|에요|여요|지요|죠)$/;
/** 앞이 명사인 것 (나머지는 "먹었습니다"처럼 동사라서 버린다) */
const NOUN_POLITE = /^(하|되|시켰|했|됐|합|됩|입|이었|이에|예|해|돼)/;
/** "저는 박선진입니다" 처럼 자기를 소개한 이름 */
const INTRO = /(?:저는|나는|이름은)\s+(?:\d+\S*\s+){0,3}([김이박최정강조윤장임한오서신권황안송전홍고문양손배백허유남심노][가-힣]{2})(?=\s*(?:입니다|이고|이라|라고|합니다|이에요|예요|이다|[.,\n]|$))/g;

const HEADINGS = new Set(
  KINDS.flatMap((k) => k.body.split("\n"))
    .map((l) => l.trim())
    .filter(Boolean),
);

/** 동사·형용사로 끝나는 말 (먹었다, 많았다, 높을수록, 먹으면서) */
const VERBY = /(었다|았다|였다|인다|는다|싶다|면서|수록|으면|어서|아서|었고|았고|였고|지만|으며|겠다|ㄴ다)$/;

/** 한 글자지만 뜻이 큰 말: "빛의", "물과", "빛보다"는 "빛", "물"로 센다 */
const ONE = new Set("빛 물 키 콩 싹 흙 잎 꽃 열 땅 돌 불 별 비 몸 피 뼈 뇌 균 알 털 땀 쌀 밥 벼 풀 숲 섬 철 납 빵 술 벌 닭 쥐 뱀 책 산 강 눈 색 맛 향 힘 공 잠 꿈 돈 법 집 손 발".split(" "));
/** 한 글자 말에 조사가 붙은 것 같지만 다른 낱말 */
const NOT_ONE = new Set("별로 별도 불과 피로 강도 열도 물가 불만 비만 철도 풀이 벌이 강의 산만 불도 공과 공로".split(" "));
/** 자리를 가리키는 한 글자 말: "곳에서", "밑의", "위에"는 키워드가 아니다 */
const PLACE = new Set("곳 밑 위 옆 앞 뒤 안 속 쪽 중 후 전 간 날 번 개 명 줄 데".split(" "));
/** 동사 줄기 끝 글자: 배우다, 자라다, 가르다 */
const VSTEM = "우이리기히치키르하되지주두쓰크보오가추라으";

/** 받침 번호 (없으면 0, ㅆ = 20) */
const jong = (ch: string) => {
  const c = ch.charCodeAt(0) - 0xac00;
  return c >= 0 && c < 11172 ? c % 28 : -1;
};
/** 형태소 분석기 없이 잡는 동사·형용사 꼴: 궁금해졌다, 바꿨다, 배우고, 다르게 */
export function isVerbForm(w: string): boolean {
  if (w.length < 2) return false;
  const last = w[w.length - 1];
  const prev = w[w.length - 2];
  if (last === "다" && (jong(prev) === 20 || (w.length >= 3 && "했졌웠렸됐갔왔봤줬켰쳤겼녔".includes(prev)))) return true; // 셌다, 했다, 궁금해졌다
  if (/(하다|되다|지다|해지다|이다|스럽다|롭다|답다)$/.test(w) && w.length >= 3) return true;
  if (last === "고" && (w.length >= 3 ? [0, 8, 20].includes(jong(prev)) : jong(prev) === 20)) return true; // 알아보고, 만들고, 생겼고, 했고
  if (last === "면" && w.length >= 3 && "이히리기우추하되지키치르오주두려보내해꾸쓰크".includes(prev)) return true; // 쌓이면, 바꾸면 (해수면, 지표면은 명사)
  if (/(보니|하니|오니|가니|되니|으니|니까)$/.test(w) && w.length >= 3) return true; // 찾아보니
  if (last === "히" && w.length >= 3) return true; // 완전히, 열심히
  if (/(르게|롭게|쉽게|렵게|높게|낮게|많게|적게|크게|작게|같게|길게|짧게|하게|답게|있게|없게)$/.test(w)) return true;
  if (/(해서|해야|하면|하니|하자|해도|했을|하던|하는지|었는지|았는지|을까|ㄹ까|는지)$/.test(w)) return true;
  if (/(려면|려고|도록|는데|던데|라서|니까|면서)$/.test(w) && w.length >= 3) return true;
  if (/[이히리기우추하되지키치]는$/.test(w) && w.length >= 3) return true;
  if (/(지는|지고|져서|졌다|졌고|지면|지게|진다|졌던|아진|어진|해진|워진|라진)$/.test(w) && w.length >= 3) return true; // 달라지는, 높아진
  if (last === "다" && w.length <= 3 && jong(prev) === 4 && !/^(판다|만다)$/.test(w)) return true; // 된다, 한다, 간다
  return false;
}

/** 꼴로 보아 키워드가 아닌 말: 하나씩, 노랗게, 다를까, 바꿔서, 나눠, 못한, 배우다가, 만든, 보니 */
function notWord(w: string) {
  const n = w.length, last = w[n - 1], prev = w[n - 2] ?? "";
  if (last === "씩") return true;
  if (last === "게" && jong(prev) === 27) return true; // 노랗게, 그렇게 (ㅎ 받침)
  if (last === "까" && jong(prev) === 8) return true; // 다를까, 될까
  if (/(꿔|봐|와|줘|써|돼|켜|펴|둬|춰|워|려|쳐|겨|혀|뤄|눠|재|세|떼|매|깨|패|채)서$/.test(w)) return true; // 바꿔서, 재서
  if (/(꿔|눠|춰|줘|봐|둬|뤄|겨|쳐|혀|져|켜|펴)요?$/.test(w)) return true; // 나눠, 맞춰, 생겨, 고쳐, 이어져요
  if (n === 2 && /[어아]$/.test(w) && [1, 2, 5, 6, 7, 9, 10, 16, 17, 19, 20, 27].includes(jong(prev))) return true; // 찍어, 넣어, 잡아 (단어, 언어, 발아는 남긴다)
  if (n >= 3 && last === "어" && jong(prev) === 0 && prev !== "이") return true; // 나누어, 바꾸어 (레이어는 남긴다)
  if (/^(못|안)(한|해|했|하|함|된|돼|됐)/.test(w)) return true; // 못한, 안 했다
  if (n >= 3 && /다가?$/.test(w) && !/(보다|마다)$/.test(w) && VSTEM.includes(w[w.lastIndexOf("다") - 1])) return true; // 배우다가, 자라다 (바다가, 숫자보다는 남긴다)
  if (n === 2 && /[든던]$/.test(w)) return true; // 만든, 하던
  if (/(었|았|였|했|됐)[던는고지음기다]?$/.test(w)) return true; // 있었던, 많았고 (낱말에는 이 글자가 안 들어간다)
  if (/[깊높많좋같넓짧얕늦옅짙굵얇밝맑붉]$/.test(stem(w))) return true; // 뜻깊은, 수많은: 꼴이 형용사
  return /^(보니|하니|되니)$/.test(w);
}

function stem(w: string) {
  if (/^[a-z0-9]+$/i.test(w)) return w.toLowerCase();
  for (const e of EOMI) if (w.length - e.length >= 2 && w.endsWith(e)) return w.slice(0, -e.length);
  for (const j of JOSA) if (w.length - j.length >= 2 && w.endsWith(j)) return w.slice(0, -j.length);
  return w;
}

/** 글에 나온 말 하나 → 키워드. 키워드가 아니면 null */
function toWord(raw: string): string | null {
  if (/^\d/.test(raw)) return null; // 30도에서, 20마리: 숫자와 단위
  if (ONE.has(raw) && raw !== "열" && raw !== "알") return raw; // 빛, 물 (열, 알은 "열 번", "알 수"일 때가 많다)
  if (ONE.has(raw[0]) && JOSA.includes(raw.slice(1)) && !NOT_ONE.has(raw)) return raw[0]; // 빛의, 물과, 키를 → 빛, 물, 키
  if (PLACE.has(raw[0]) && JOSA.includes(raw.slice(1))) return null; // 곳에서, 밑의
  if (notWord(raw)) return null;
  if (raw.length === 2 && /[은는을를]$/.test(raw)) return null; // 높은, 먹는, 먹을, 나를: 앞이 한 글자라 낱말이 아니다
  if (raw.length === 2 && /^[개명번권장마층곳채][로를을가이는은에와과도만]$/.test(raw)) return null; // 두 개로, 세 명이: 세는 말
  if (THING.test(raw)) return null;
  const end = raw.match(POLITE)?.[0];
  if (end) {
    const head = raw.slice(0, -end.length);
    if (head.length < 2 || !NOUN_POLITE.test(end)) return null;
    raw = head;
  } else if (VERBY.test(raw) || isVerbForm(raw)) return null;
  if (raw.length >= 3 && raw.endsWith("다") && !/(마다|보다)$/.test(raw) && jong(raw[raw.length - 2]) === 0) raw = raw.slice(0, -1); // 한계다 → 한계 (받침 없는 말 뒤 '다'는 '이다')
  if (JOSA.includes(raw)) return null; // "3%에서"의 에서
  if (CHAT.has(raw) || (raw.length === 2 && raw[1] === "를")) return null; // 표를, 나를
  const w = stem(raw);
  if (THING.test(w) || GENERIC.has(raw) || w.endsWith("으")) return null; // "한거는" → 한거, "앞으로" → 앞으
  if (w !== raw && (VERBY.test(w) || isVerbForm(w) || w.endsWith("르"))) return null; // 조사를 떼니 동사: 이야기하다가, 키운다는, 거르는
  if (w.length < 2 || STOP.has(w) || STOP.has(raw) || CHAT.has(w)) return null;
  if (/^[a-z0-9]+$/.test(w) && (w.length < 3 || /^(.)\1+$/.test(w))) return null; // mm, cm 같은 단위와 dddd
  if (w.length === 2 && /[고게며에]$/.test(raw) && raw === w) return null; // 먹고, 넣고, 개에
  return w;
}

export type Keyword = { word: string; n: number };

const TOKEN = /\d*[가-힣]+|[A-Za-z][A-Za-z0-9]+/g; // 숫자 바로 뒤 글자(30도에서)는 숫자와 같이 잘라서 버린다
const SENTENCE = /(?<=[.!?。])\s+|\n+/;

/**
 * 키워드 순위. AI 없이 글의 짜임으로 고른다.
 * 나온 횟수 × (첫 줄(제목·주제)에 나온 말이면 2배) × (여러 줄에 퍼져 있으면 조금 더). 흔한 말(실험, 변화)은 뒤로, 보고서 말(조사, 인터넷)은 빼고.
 * 조사 없이 자꾸 붙어 나오는 두 낱말은 한 키워드로 ("미세 플라스틱", "온도 변화").
 */
function ranked(text: string, skip: string[]) {
  text = withoutMarkers(text);
  // 이름은 키워드가 아니다: 자기소개 이름과 모둠원 이름 (박서진, 서진, 서진이가, 서진아)
  const names = new Set([...text.matchAll(INTRO)].map((m) => m[1]));
  for (const n of skip) {
    const g = n.length === 3 ? n.slice(1) : n.length === 4 ? n.slice(2) : n;
    for (const f of [n, g, g + "이", g + "아", g + "야"]) names.add(f);
  }
  const heads = headingLines(text);
  const count = new Map<string, number>();
  const spread = new Map<string, Set<number>>();
  const pairs = new Map<string, number>();
  let topic: Set<string> | null = null;
  text.split("\n").forEach((line, li) => {
    if (heads.has(li) || HEADINGS.has(line.trim())) return; // 소제목은 세지 않는다
    const raws = line.match(TOKEN) ?? [];
    const ws = raws.map((r, i) => {
      // "치우칠 수", "볼 때": 뒤에 수·때·것이 오는 ㄹ 꼴은 동사
      const w = toWord(r);
      if (w === r && jong(r[r.length - 1]) === 8 && /^(수|때|것|거|줄|뿐|만큼|예정|계획)/.test(raws[i + 1] ?? "")) return null;
      if (w === r && r.endsWith("지") && /^(못|않|말|마)/.test(raws[i + 1] ?? "")) return null; // 맞추지 못한
      return w && !names.has(w) ? w : null;
    });
    ws.forEach((w, i) => {
      if (!w) return;
      count.set(w, (count.get(w) ?? 0) + 1);
      if (!spread.has(w)) spread.set(w, new Set());
      spread.get(w)!.add(li);
      const v = ws[i + 1];
      if (v && raws[i] === w && !GENERIC.has(w)) pairs.set(w + " " + v, (pairs.get(w + " " + v) ?? 0) + 1);
    });
    if (!topic && ws.some(Boolean)) topic = new Set(ws.filter((w): w is string => !!w));
  });
  for (const [p, n] of [...pairs].sort((x, y) => y[1] - x[1])) {
    const [a, b] = p.split(" ");
    if (n < 2 || n * 2 < (count.get(a) ?? 0) || (count.get(a) ?? 0) < n || (count.get(b) ?? 0) < n) continue;
    count.set(p, n);
    spread.set(p, spread.get(a)!);
    count.set(a, count.get(a)! - n);
    count.set(b, count.get(b)! - n);
  }
  const top = topic as Set<string> | null;
  return [...count]
    .filter(([w, n]) => n > 0 && !GENERIC.has(w))
    .map(([word, n]) => {
      const parts = word.split(" ");
      const s =
        n *
        (parts.every((x) => WEAK.has(x) || GENERIC.has(x)) ? 0.35 : 1) *
        (parts.some((x) => top?.has(x)) ? 2 : 1) *
        (1 + 0.15 * Math.min(spread.get(word)?.size ?? 1, 4)) *
        (parts.length > 1 ? 1.3 : 1);
      return { word, n, s };
    })
    .sort((a, b) => b.s - a.s || b.word.length - a.word.length);
}

/** skip: 키워드로 안 볼 이름들 (모둠원) */
export function keywords(text: string, max = 36, skip: string[] = []): Keyword[] {
  return ranked(text, skip)
    .slice(0, max)
    .map(({ word, n }) => ({ word, n }));
}

/** 문장 속 키워드 번호들. 붙어 나온 두 낱말 키워드("미세 플라스틱")도 찾는다 */
function hits(sentence: string, index: Map<string, number>, out: Set<number>) {
  const raws = sentence.match(TOKEN) ?? [];
  for (let i = 0; i < raws.length; i++) {
    const w = toWord(raws[i]) ?? "";
    const v = i + 1 < raws.length ? toWord(raws[i + 1]) : null;
    const pair = v && raws[i] === w ? index.get(w + " " + v) : undefined;
    if (pair !== undefined) {
      out.add(pair);
      i++;
    } else if (index.has(w)) out.add(index.get(w)!);
  }
}

/** 낱말이 들어간 문장들 */
export function sentencesWith(text: string, word: string, max = 4) {
  return text
    .split(/(?<=[.!?。])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s && s.toLowerCase().includes(word.toLowerCase()) && !HEADINGS.has(s))
    .slice(0, max);
}

/** 별자리 지도용: 키워드(별)와 같은 문장에 함께 나온 횟수(선). goal 이 있으면 마지막 별이 진로 별. */
export type Graph = {
  nodes: (Keyword & { goal?: boolean; group?: string })[];
  edges: { a: number; b: number; w: number; label?: string }[];
  groups?: { name: string; summary: string }[];
};

export function keywordGraph(text: string, max = 28, goal = "", skip: string[] = []): Graph {
  text = withoutMarkers(text);
  const terms = goal
    .split(/[\s,]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
  const isGoal = (w: string) => terms.some((t) => w.includes(t) || t.includes(w));
  const nodes: Graph["nodes"] = keywords(text, max + 4, skip)
    .filter((k) => !terms.length || !isGoal(k.word))
    .slice(0, max);
  const index = new Map(nodes.map((k, i) => [k.word, i]));
  const g = nodes.length;
  let goalHits = 0;
  const weight = new Map<string, number>();
  const heads = headingLines(text);
  const sentences = text.split("\n").flatMap((line, li) => (heads.has(li) || HEADINGS.has(line.trim()) ? [] : line.split(SENTENCE)));
  for (const sentence of sentences) {
    const seen = new Set<number>();
    hits(sentence, index, seen);
    if (terms.length && terms.some((t) => sentence.includes(t))) {
      seen.add(g);
      goalHits++;
    }
    const ids = [...seen].sort((x, y) => x - y);
    for (let x = 0; x < ids.length; x++)
      for (let y = x + 1; y < ids.length; y++) {
        const k = ids[x] + "-" + ids[y];
        weight.set(k, (weight.get(k) ?? 0) + 1);
      }
  }
  if (terms.length) nodes.push({ word: goal.trim(), n: Math.max(1, goalHits), goal: true });
  const edges = [...weight].map(([k, w]) => {
    const [a, b] = k.split("-").map(Number);
    return { a, b, w };
  });
  return { nodes, edges };
}

/** 낱말마다 누가 가장 많이 썼는지. runs 는 lib/docs.ts authorship() 결과 */
export function ownersOf(runs: { text: string; userId: number | null }[]) {
  const by = new Map<string, Map<number, number>>();
  for (const r of runs) {
    if (r.userId === null) continue;
    const raws = r.text.match(TOKEN) ?? [];
    raws.forEach((raw, i) => {
      const w = toWord(raw);
      if (!w) return;
      const v = i + 1 < raws.length ? toWord(raws[i + 1]) : null;
      for (const k of v && raw === w ? [w, w + " " + v] : [w]) {
        const m = by.get(k) ?? new Map<number, number>();
        m.set(r.userId!, (m.get(r.userId!) ?? 0) + 1);
        by.set(k, m);
      }
    });
  }
  const out: Record<string, number> = {};
  for (const [w, m] of by) out[w] = [...m].sort((a, b) => b[1] - a[1])[0][0];
  return out;
}

/** AI 분석 결과(lib/galaxyAi.ts)로 별자리를 만든다. 별 크기는 글에 실제로 나온 횟수. */
export function aiGraph(
  text: string,
  a: {
    concepts: { name: string; aliases: string[]; group: string }[];
    links: { a: string; b: string; label: string }[];
    groups: { name: string; summary: string }[];
  },
  goal = "",
): Graph {
  const lower = text.toLowerCase();
  const count = (s: string) => {
    if (!s) return 0;
    let n = 0;
    for (let i = lower.indexOf(s.toLowerCase()); i >= 0; i = lower.indexOf(s.toLowerCase(), i + s.length)) n++;
    return n;
  };
  const concepts = a.concepts.filter((c) => c.name.trim() && !GENERIC.has(c.name.trim())).slice(0, 40); // AI가 넣은 "조사", "인터넷"도 뺀다
  const nodes: Graph["nodes"] = concepts.map((c) => ({
    word: c.name.trim(),
    n: Math.max(1, ...[c.name, ...c.aliases].map(count)),
    group: c.group,
  }));
  const index = new Map(nodes.map((k, i) => [k.word, i]));
  const terms = goal.split(/[\s,]+/).filter((t) => t.length >= 2);
  const g = nodes.length;
  let goalHits = 0;
  const weight = new Map<string, { w: number; label?: string }>();
  const add = (x: number, y: number, label?: string) => {
    if (x === y) return;
    const k = Math.min(x, y) + "-" + Math.max(x, y);
    const cur = weight.get(k) ?? { w: 0 };
    weight.set(k, { w: cur.w + 1, label: label ?? cur.label });
  };
  for (const sentence of text.split(SENTENCE)) {
    const low = sentence.toLowerCase();
    const seen = concepts
      .map((c, i) => ([c.name, ...c.aliases].some((t) => t && low.includes(t.toLowerCase())) ? i : -1))
      .filter((i) => i >= 0);
    if (terms.length && terms.some((t) => sentence.includes(t))) {
      seen.push(g);
      goalHits++;
    }
    for (let x = 0; x < seen.length; x++) for (let y = x + 1; y < seen.length; y++) add(seen[x], seen[y]);
  }
  for (const l of a.links) {
    const x = index.get(l.a.trim());
    const y = index.get(l.b.trim());
    if (x !== undefined && y !== undefined) add(x, y, l.label);
  }
  if (terms.length) nodes.push({ word: goal.trim(), n: Math.max(1, goalHits), goal: true });
  const edges = [...weight].map(([k, v]) => {
    const [x, y] = k.split("-").map(Number);
    return { a: x, b: y, w: v.w, label: v.label };
  });
  return { nodes, edges, groups: a.groups };
}

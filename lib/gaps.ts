import { partsOf, type AddedKind } from "./added";
import { blockLines, isMarker } from "./blocks";
import { BLANK_WORD, HEADING_STYLE, headingLines, limitOf } from "./docView";
import { fillFrame, fitJosa, jong } from "./josa";
import { numbersIn } from "./spoken";
import { NEED, standardOf, type Need } from "./standards";
import { amountOf, clean, parse, toNoun, toReason, toSentence, toneOf, WHEN, type Tone } from "./tone";

/*
 * 빈 곳 찾기. AI 없이 이 브라우저에서 규칙으로만 찾는다.
 * AI가 쓴 초안에는 그 모둠만 아는 사실(횟수, 숫자, 까닭, 출처, 맡은 사람)이 빠져 있다.
 * 그런 문장마다 짧은 질문을 붙이고, 답을 그 문장에 넣은 글(make)을 만든다.
 */

export type Gap = {
  id: string; // 규칙 이름 + 문장. 문장이 바뀌면 달라진다
  group: 0 | 1 | 2 | 3;
  why: string;
  ask: string;
  hint: string;
  quote: string; // 글에 있는 그대로. 빈 문자열이면 새로 넣는 자리
  start: number;
  place?: string; // 새로 넣는 자리의 칸 이름
  make?: (answer: string) => string; // 답을 넣은 새 문장. 없으면 답할 것이 없는 안내
  note?: (answer: string) => string; // 답이 모자랄 때 알려 줄 말
  cuts?: [number, number][]; // 지우기만 하면 되는 곳들
  sure?: boolean; // 맞으면 "맞아요"만 누르면 되는 것
};

export const GROUPS = ["지우기", "바로 답하기", "찾아보기", "생각해 보기"];

const hash = (s: string) => {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
};

/* ---------- 문장에 답 넣기 ---------- */

type Put = (s: string, m: RegExpMatchArray, answer: string, tone: Tone) => string;

const isPiece = (a: string) => parse(a).kind === "noun"; // "3번, 10분씩"처럼 문장이 아닌 답
/** 문장으로 답해도 이름만: "콩으로 했어" → "콩", "상온에서 함" → "상온" */
const nameOf = (a: string) =>
  isPiece(a) ? clean(a) : clean(a).match(/^(.{1,30}?)(?:에서|으로|로|을|를|이|가)?\s?(?:했|함|하였|썼|씀|사용[했함]|구[했함]|골랐|정[했함]|맞[췄춤]|심었|키웠|봤|읽었|있었|이었|였|이다|이야|야|뒀|둠|됐|됨)[가-힣]*$/)?.[1];
const splice = (s: string, at: number, len: number, word: string) => s.slice(0, at) + word + fitJosa(word, s.slice(at + len));

const after = (frame?: string): Put => (s, _m, a, tone) => `${s} ${toSentence(a, tone, frame)}`;
/** 문장 끝 마침표 앞에 괄호로 */
const paren = (s: string, a: string) => s.replace(/([.!?]*)$/, `(${clean(a)})$1`);
/** 출처는 주소가 망가지지 않게 거의 그대로: "유튜브에서 봤어" → "유튜브" */
const sourceName = (a: string) => a.trim().replace(/[.\s]+$/, "").replace(/(?<=\S)\s*(에서|에|한테|가|이)?\s*(봤|본 ?거|봄|찾|나왔|나옴|나온|읽|배웠|배움|들었|들음|알려 ?[줬줌주준])[가-힣 ]*$/, "");
const cite: Put = (s, _m, a) => s.replace(/\s*⚠\uFE0F?\s*/g, " ").trim().replace(/([.!?]*)$/, `(출처: ${sourceName(a)})$1`);
const weakSource = (a: string) =>
  /챗 ?지피티|지피티|gpt|클로드|제미나이|뤼튼|퍼플렉시티|코파일럿|(^|[^a-z])ai([^a-z]|$)/i.test(a)
    ? "AI가 한 말은 출처가 못 돼요. 원래 글을 찾아서 적거나, 못 찾으면 이 문장을 빼세요."
    : /^(네이버|구글|다음|유튜브|인터넷|나무위키|위키백과|논문|뉴스|기사|책|교과서|블로그|카페|사이트|누리집|상식|수업)$/.test(sourceName(clean(a)))
      ? "제목이나 쪽수까지 적어야 선생님이 찾아볼 수 있어요."
      : "";
/** 언제, 무엇을 보고: 문장 앞에 붙인다 */
const LINK = /^(이에|이를 통해|이로 인해|이로써|(이번|이|본|이런|이러한) (탐구|실험|활동|경험|과정|조사|연구|수업|발표|과제|프로젝트|기회)( ?(활동|과정))?(에서|(을|를) 통해서?|(을|를) 하면서)|또한|그리고|그래서|따라서|나아가),?\s+/;
const lead: Put = (s, _m, a, tone) => {
  if (parse(a).kind === "clause") return `${toSentence(a, tone)} ${s}`;
  const w = clean(a);
  return `${WHEN.test(w) ? w : `${fillFrame("{}을/를", w)} 통해`} ${s.replace(LINK, "")}`;
};
/** 숫자: 짧은 답이면 그 자리에, 문장이면 뒤에 */
const number = (inline: (s: string, m: RegExpMatchArray, a: string) => string): Put => (s, m, a, tone) => {
  const w = isPiece(a) ? clean(a) : amountOf(a);
  return w ? inline(s, m, w) : `${s} ${toSentence(a, tone)}`;
};
/** 누구나 쓰는 말만 있던 문장은 답으로 바꾸고, 다른 내용이 있던 문장은 그대로 두고 뒤에 잇는다 */
const swapStock = (s: string, m: RegExpMatchArray, x: string) =>
  m.index! <= 20 || (m.index! <= 45 && /^(이번|이|본|이러한|앞으로도?)\s/.test(s)) ? x : `${s} ${x}`;
/** 알게 된 것: "로그가 왜 필요한지 알았어"는 그대로, "반복이 중요해"는 "반복이 중요하다는 것을 배웠다"로 */
const known = (a: string, verb: string, tone: Tone) => {
  const x = toSentence(a, "da");
  return /(알았|알게 (됐|되었)|배웠|느꼈|깨달았|이해했)다\.$/.test(x) ? toSentence(a, tone) : toSentence(fillFrame(`{}을/를 ${verb}`, toNoun(a)), tone);
};
/** 이름을 그 자리에 바로 넣어도 되는 말 */
const THING = /^(식물|동물|생물|재료|자료|활동|방법|분야|과목|책|음식|물질|시료|도구|기구|변인|프로그램|언어|지역|나라|국가|약품|씨앗|꽃|물고기|과일|채소|기관|단체|악기|영상|기사|사이트|실험)$/;

/* ---------- 규칙 ---------- */

type Rule = {
  id: string;
  re: RegExp;
  not?: RegExp;
  group: 1 | 2 | 3;
  why: string;
  ask: string | ((m: RegExpMatchArray) => string);
  hint: string | ((m: RegExpMatchArray) => string);
  put: Put;
  /** 같은 칸에 이런 말이 이미 있으면 묻지 않는다 */
  unless?: RegExp;
  /** 바로 앞, 바로 뒤 문장이 이미 답하고 있으면 묻지 않는다 */
  prev?: RegExp;
  next?: RegExp;
};

/** 문장에서 이미 물은 것은 글 전체에서 또 묻지 않는다: 규칙 → lib/standards.ts 의 필요한 것 */
const COVERS: Record<string, string> = {
  times: "repeat", measure: "repeat", degree: "number", effect: "number", success: "number",
  source: "source", trend: "source", check: "source", hard: "limit", plan: "next",
  learned: "change", goodtime: "change", understand: "change", growth: "change",
};

/** "다양한 식물"처럼 이름이 없는 말에 보여 줄 예 */
const NAMES: Record<string, string> = {
  식물: "양파, 콩, 선인장", 활동: "모둠 토론, 발표", 자료: "교과서, 기사 2개", 실험: "발아 실험, 염분 실험", 분야: "농업, 바다 양식",
  방법: "설문, 현미경 관찰", 문제: "소음, 급식 줄", 의견: "자리 바꾸기, 청소 당번", 재료: "소금, 거름종이", 원인: "온도, 물의 양", 요인: "온도, 물의 양",
};

const COUNTED = /(\d+|한|두|세|네|다섯|여섯|일곱|열)\s?(번|회|차례|분|시간|일|주|개월|달|초)(?![가-힣]*째)/;
const SOURCED = /\[\d+[\d,\s-]*\]|https?:|「|『|《|출처|\([^()]{0,40}(19|20)\d\d[^()]*\)/;
const SAME = "누가 써도 똑같은 문장이에요";
/** 실제로 있었던 장면이 있는 문장 */
const SCENE = /\d|(때|다가|더니|니까|시간에|수업에서) |[아어여해와워려져]서 /;

const RULES: Rule[] = [
  {
    id: "check", re: /⚠/, group: 2, why: "AI가 자신 없다고 표시한 곳이에요",
    ask: "이거 진짜 맞아? 어디서 확인했어?", hint: "예: 교과서 132쪽", put: cite,
  },
  {
    id: "source", not: SOURCED, group: 2, why: "출처가 없어요",
    re: /(?<!설문 ?)(연구|조사|논문|통계|보고서|기사|뉴스|보도|문헌|전문가)[가-힣]{0,3}에 (따르면|의하면)|전문가들은|알려져 ?있|알려졌|보고되|보고된 바|밝혀졌|밝혀져|입증되|입증됐|(라고|다고) 한다|(세계|국내|우리나라|매년|연간).{0,30}\d[\d,.]*\s?(%|퍼센트|명|톤|억|만|개)/,
    ask: "어디서 본 거야? 제목이랑 주소를 적어 줘", hint: "예: 국립수산과학원 누리집 https://…", put: cite,
  },
  {
    id: "trend", not: SOURCED, group: 2, why: "어디서 나온 말인지 없어요",
    re: /(현대|오늘날|최근|요즘|현재).{0,25}(주목|각광|관심|화두).{0,8}(받|있|높|되)|급(속|격)(도로|히|하게) (발전|성장|증가|확산)|(큰|심각한|중요한) (문제|화두|이슈)로/,
    ask: "이 말 어디서 봤어? 기사나 책 이름이 뭐야?", hint: "예: 환경부 2025년 자료", put: cite,
  },
  {
    id: "learned", group: 3, why: SAME, next: SCENE,
    re: /((?:많은|여러|다양한|소중한|새로운|값진) ?(?:것|점|경험|교훈|지식|사실)들?)(을|를)? ?(배|느|알게|얻|깨달|쌓)/,
    ask: "배운 것 중에 하나만 꼽으면 뭐야?", hint: "예: 그럴듯한 숫자도 한 번 더 확인해야 한다는 거",
    put: (s, m, a, tone) => {
      const tail = s.slice(m.index! + m[0].length);
      if (tail.length > 24 || /[,고며] /.test(tail)) return splice(s, m.index!, m[1].length, toNoun(a));
      return s.slice(0, m.index) + known(a, "배웠다", tone);
    },
  },
  {
    id: "goodtime", group: 3, why: SAME, next: SCENE,
    re: /(뜻깊은|유익한|의미 ?있는|소중한|좋은|값진|특별한|보람찬|잊지 못할) (시간|경험|기회|활동|추억)/,
    ask: "제일 기억나는 장면 하나만 말하면?", hint: "예: 세 번째에 처음으로 값이 나왔을 때",
    put: (s, m, a, tone) => swapStock(s, m, toSentence(/때$/.test(clean(a)) ? `${clean(a)}가 가장 기억에 남는다` : a, tone, "{}이/가 가장 기억에 남는다")),
  },
  {
    id: "plan", not: /\d/, group: 3, why: "무엇을 할지 안 보여요", next: /\d|먼저/,
    re: /(꾸준히|지속적으로|계속(해서)?|더욱|앞으로도?|열심히|끊임없이).{0,40}(하겠|할 것|할 계획|할 예정|해 ?나가|나갈|고 싶|하고자|노력)/,
    ask: "제일 먼저 할 일 하나만 정하면? 언제 할 거야?", hint: "예: 겨울방학에 다른 식물 3개로 다시 재 볼 거야",
    put: (s, m, a, tone) => swapStock(s, m, toSentence(a, tone, "먼저 {}부터 할 것이다")),
  },
  {
    id: "understand", group: 3, why: SAME, next: SCENE,
    re: /(이해도?|안목|시야|견문)(를|을)? ?(높|넓|깊|키)|(깊이|깊게|폭넓게)( 있게)? ?(이해|탐구|고민|생각|공부)/,
    ask: "알게 된 걸 친구한테 말하듯 한 문장으로 하면?", hint: "예: 플랑크톤이 먹으면 물고기 몸에도 쌓인다는 거",
    put: (s, m, a, tone) => swapStock(s, m, known(a, "이해하게 되었다", tone)),
  },
  {
    id: "various", not: /등 (다양한|여러)|같은 (다양한|여러)/, next: /\d/, group: 1, why: "무엇인지 이름이 없어요",
    re: /(다양한|여러 가지) (?!(것|점|경험|교훈|지식|사실))([가-힣]{1,6}?)(들?)(?=(을|를|이|가|은|는|에서|에|의|으로|로|과|와)?([\s.,]|$))/,
    ask: (m) => `어떤 ${m[3]}? 두세 개만 이름을 말해 봐`, hint: (m) => (NAMES[m[3]] ? `예: ${NAMES[m[3]]}` : ""),
    put: (s, m, a, tone) => {
      const w = nameOf(a);
      if (!w) return `${s} ${toSentence(a, tone)}`;
      if (/^\d+\s?[가-힣]{1,3}$/.test(w)) return splice(s, m.index!, m[0].length, `${m[3]} ${w}`);
      return THING.test(m[3]) ? splice(s, m.index!, m[0].length, w) : s.slice(0, m.index) + `${w} 같은 ${m[3]}` + s.slice(m.index! + m[0].length);
    },
  },
  {
    id: "times", next: COUNTED, group: 1, why: "몇인지 숫자가 없어요",
    re: /(여러|수) ?(번|차례|회|명|개|마리|장|그루|날)|수차례|반복적으로/,
    ask: (m) => `정확히 몇 ${m[2] === "차례" || !m[2] ? "번" : m[2] === "날" ? "일" : m[2]}?`, hint: (m) => `예: 3${m[2] === "차례" || !m[2] ? "번" : m[2] === "날" ? "일" : m[2]}`,
    put: number((s, m, a) => splice(s, m.index!, m[0].length, /^(약 )?\d+$/.test(a) ? a + (m[2] === "차례" || !m[2] ? "번" : m[2] === "날" ? "일" : m[2]) : a)),
  },
  {
    id: "amount", next: /\d/, group: 1, why: "얼마인지 숫자가 없어요",
    re: /(일정한?|적당한?|충분한|소량의|적절한) ?(시간|기간|간격|양|농도|온도|거리|크기|비율|속도)(?!하)/,
    ask: (m) => `${fillFrame("{}이/가", m[2])} 정확히 얼마였어?`,
    hint: (m) => `예: ${{ 시간: "10분", 기간: "2주", 간격: "30분", 양: "5mL", 농도: "2%", 온도: "25℃", 거리: "10cm", 크기: "2cm", 비율: "1대 3", 속도: "초속 2m" }[m[2]]}`,
    put: number((s, m, a) => (/^간격(으로|을 두고)/.test(m[2] + s.slice(m.index! + m[0].length)) && /(마다|번)(씩)?$/.test(a) ? s.slice(0, m.index) + a + s.slice(m.index! + m[0].length).replace(/^(으로|을 두고)/, "") : /시간|기간|양/.test(m[2]) ? splice(s, m.index!, m[0].length, a) : s.slice(0, m.index) + `${a} ${m[2]}` + s.slice(m.index! + m[0].length))),
  },
  {
    id: "degree", not: /\d/, next: /\d/, group: 1, why: "얼마나인지 숫자가 없어요",
    re: /(크게|많이|훨씬|상당히|급격히|급격하게|눈에 띄게|뚜렷하게|현저히|확연히|확연하게|다소|약간|매우|빠르게) ?(증가|감소|상승|하락|높|낮|늘|줄|커졌|커지|작아|빨|느렸|느려|길어|짧아|많|적었|차이|향상|개선|달라|먹|자랐|자라)/,
    ask: "얼마에서 얼마로 바뀌었어?", hint: "예: 12cm에서 18cm로",
    put: number((s, m, a) => {
      const w = /^\S*\d\S*에서 \S*\d[^\s로]*$/.test(a) ? fillFrame("{}으로/로", a) : a;
      // "12cm에서 18cm로"나 "약 1.3배"는 "크게" 자리에 넣는다. 나머지는 괄호로
      const by = /^(약 )?\d[\d.,]*\s?(배|%|℃|도|번|회|개|명|마리|초|분|시간|일|주|점|칸|[a-zA-Z/]+)$/.test(a);
      return /로$/.test(w) || by ? s.slice(0, m.index) + w + s.slice(m.index! + m[1].length) : paren(s, a);
    }),
  },
  {
    id: "survey", not: /\d/, next: /\d/, group: 1, why: "몇 명인지 없어요",
    re: /(설문|인터뷰|면담)( ?조사)?(를|을)? ?.{0,8}(하였|했|진행|실시|함)/,
    ask: "몇 명한테, 언제 물어봤어?", hint: "예: 5월에 우리 반 28명한테",
    put: number((s, m, a) => `${s.slice(0, m.index).replace(/\S+(에게|한테|[을를] 대상으로) *$/, "")}${a}${/[에게서]$/.test(a) ? "" : "에게"} ${s.slice(m.index)}`),
  },
  {
    id: "measure", not: /\d|매일|매주|매시간/, next: /\d/, unless: COUNTED, group: 1, why: "몇 번, 얼마 동안인지 없어요",
    re: /(측정|관찰|실험|기록|촬영|배양|가열|투여|재배|반복)(을|를)? ?(하였|했|진행하였|진행했|실시하였|실시했|실시함|진행함|하고(?!자| ?싶)|하여|함(?=[.\s]|$))|(쟀|재었|키웠|길렀)다/,
    ask: "몇 번, 얼마 동안 했어?", hint: "예: 3번, 10분씩",
    put: number((s, m, a) => `${s.slice(0, m.index)}${a} ${s.slice(m.index)}`),
  },
  {
    id: "effect", not: /\d/, next: /\d/, prev: /\d/, group: 1, why: "결과에 숫자가 없어요",
    re: /(차이|변화|효과|상관관계)(가|를|을|도)? ?(나타났|있었|보였|확인하|확인했|확인함|컸|뚜렷)|(크게|많이|확연히|확연하게|뚜렷하게|상당히|서로|모두|각각) 달랐/,
    ask: "그게 숫자로 얼마였어?", hint: "예: 3.2℃ 차이", put: number((s, _m, a) => paren(s, a)),
  },
  {
    id: "why", not: /때문|위해|위하여|[아어여해와워려라]서|므로|려고|고자|까닭|이유|니까|다가|보고|듣고|읽고|왜 /, next: /때문|위해|므로|까닭|이유|그렇게 (했|하였|정했|함)/, prev: /때문|[아어여해와워려져]서 /, group: 1, why: "왜 그랬는지 없어요",
    re: /(선택|선정|채택|결정|설정)(하였|했|함)|(골랐|(?<![가-힣])정했|(?<![가-힣])정하였)다/,
    ask: "왜 그걸로 정했어?", hint: "예: 잎이 커서 전극을 꽂기 쉬웠어", put: (s, _m, a, tone) => `${s} ${toReason(a, tone)}`,
  },
  {
    id: "hard", not: /때문|느라|[가-힣](?<!에)서 .{0,14}(어려|힘들|문제|오류)/, next: /때문|느라|해결|고쳤|바꾸|바꿨|붙|그래서|다시|[아어여해와워려져]서 /, prev: SCENE, group: 1, why: "무엇이 어려웠는지 없어요",
    re: /(어려움|시행착오|문제점?|오류)(이|가|을|를|도)? ?(있었|겪|발생|생겼|거쳤|거치|많았)|힘들었|어려웠/,
    ask: "뭐가 어려웠고, 어떻게 풀었어?", hint: "예: 전극이 자꾸 빠져서 테이프로 붙였어", put: after("{}이/가 어려웠다"),
  },
  {
    id: "success", not: /\d/, next: /\d|근거는/, group: 1, why: "무엇을 보고 그런지 없어요",
    re: /(성공적으로|원활하게|효과적으로|체계적으로|효율적으로|완벽하게) [가-힣]+(였|했|함|됨|됐|되었|쳤|침)/,
    ask: "뭘 보면 잘됐다는 걸 알 수 있어?", hint: "예: 10번 중에 9번 맞혔어", put: after("근거는 {}이다"),
  },
  {
    id: "value", not: SCENE, prev: SCENE, next: SCENE, group: 3, why: SAME,
    re: /(중요성|소중함|필요성|심각성|가치)(을|를|에 대해) ?(깨달|느|알게|실감|인식|이해)/,
    ask: "그걸 느낀 순간이 언제였어?", hint: "예: 한 명이 빠지니까 실험을 못 했을 때", put: lead,
  },
  {
    id: "interest", not: /(서|다가|때|보고|듣고|면서|며|시간에|수업에) .*(흥미|관심|호기심|의문|궁금)/, prev: SCENE, next: SCENE, group: 3, why: "언제부터인지 없어요",
    re: /(흥미|관심|호기심|의문|궁금증)(을|를|이|가)? ?(가지게|갖게|가졌|생기|생겼|생김|느끼|느꼈|커)/,
    ask: "언제, 뭘 보고 그렇게 됐어?", hint: "예: 생명과학 시간에 먹이사슬 배울 때", put: lead,
  },
  {
    id: "ability", not: SCENE, prev: SCENE, next: SCENE, group: 3, why: SAME,
    re: /(문제 ?해결|의사소통|협업|협력|비판적 사고|창의|탐구|소통|사고|분석|리더십)[가-힣 ]{0,6}(력|역량|리더십)(을|를|이|도)? ?(기를|길렀|기르|키울|키웠|키우|향상|함양|높)/,
    ask: "그 힘을 쓴 때가 언제였어?", hint: "예: 회로가 안 돼서 부품을 하나씩 빼 볼 때", put: lead,
  },
  {
    id: "growth", prev: SCENE, next: SCENE, group: 3, why: SAME,
    re: /성장(할 수|하는 (계기|시간)|했|하였|함)|보람을? ?느|뿌듯|성취감을? ?느|(도움|계기|밑거름|발판)[이가] (되었|됐|됨|될 것|되어)/,
    ask: "전에는 못 했는데 지금은 되는 게 뭐야?", hint: "예: 표만 보고도 이상한 값을 찾을 수 있어", put: (s, _m, a, tone) => `${toSentence(a, tone, "이제 {}을/를 할 수 있다")} ${s}`,
  },
  {
    id: "important", group: 3, why: "까닭이 없어요",
    re: /중요하다고? ?(생각|느|할 수|본다)|(중요한|핵심적인|필수적인) (역할|요소|의미)/, not: /때문|왜냐|면 /, next: /때문|왜냐|면 /, prev: SCENE,
    ask: "그게 없으면 어떻게 돼?", hint: "예: 온도가 다르면 뭐 때문에 달라졌는지 모르게 돼",
    put: (s, _m, a, tone) => `${s} ${toSentence(a.replace(/함$/, "해").replace(/됨$/, "돼").replace(/짐$/, "져"), tone)}`, // 못 함 → 못 한다
  },
  {
    id: "expect", next: /쓸 수 있/, group: 3, why: "누구에게 어디에 쓰이는지 없어요",
    re: /기여할 수|이바지|것으로 (기대|예상)(되|된|됨|한)|활용될 수 있을 것/,
    ask: "누가, 어디에 쓸 수 있어?", hint: "예: 화분 물 주는 때를 알려 주는 데", put: after("{}에 쓸 수 있다"),
  },
];

/* ---------- 빈칸 ---------- */

const BLANK =
  /\[(?!\s*(?:\d|표|그림|사진|부록|식)[\s\d,.–-]*\])([^[\]\n]{0,40})\]|(?<![A-Za-z0-9_])\((\s*|[^()\n]{0,25}(?:입력|기입|적어 ?주세요|채워 ?주세요|넣어 ?주세요|작성 ?필요|추가 ?필요|확인 ?필요))\)|(?<![A-Za-z])(?:O{2,}|X{2,})(?![A-Za-z])|[○◯]{2,}|_{3,}|(?<![\d.,:])0{2,}(?=[가-힣])|(?<![A-Za-z])N(?=(?:번|회|명|개|일|주|년|월|차례|시간|분|초|가지))|(?<=\s)\?{2,}(?=[가-힣\s%℃])|(?<![ㄱ-ㅎ가-힣])ㅇㅇ+(?=[가-힣\s])/g;
const UNIT = /^(초|분|시간|번|회|명|개|도|℃|%|cm|mm|km|m|kg|mg|g|mL|ml|L|V|mV|Hz|배|점|원|일|주|쪽|권)/;

function blankAsk(label: string): [string, string, 1 | 2] {
  if (/출처|참고/.test(label)) return ["어디서 본 거야? 제목이랑 주소를 적어 줘", "예: 국립수산과학원 누리집 https://…", 2];
  const w = label.replace(/^(여기에?|예시?:?|실제|구체적인?|직접)\s*|\s*(을|를)?\s*(입력|기입|작성|추가|필요|채우기|넣기|적기|적어 ?주세요|채워 ?주세요|넣어 ?주세요).*$/g, "").trim();
  if (!w || !/[가-힣A-Za-z]/.test(w)) return ["이 빈칸에 뭐가 들어가?", "", 1];
  if (/날짜|기간|언제|시기/.test(w)) return [`${fillFrame("{}이/가", w)} 언제야?`, "예: 5월 12일", 1];
  if (/수치|시간|횟수|값|온도|길이|무게|농도|개수|인원|거리|속도|비율|점수|크기|높이|수$/.test(w)) return [`${fillFrame("{}이/가", w)} 얼마였어?`, "", 1];
  return [`${fillFrame("{}이/가", w)} 뭐야?`, "", 1];
}

/* ---------- AI가 남긴 말과 기호 ---------- */

const CHATTY =
  /^(물론입니다|물론이죠|물론이에요|네,? 알겠습니다|알겠습니다|좋습니다[!.])|(요청|부탁|말씀)하신 .{0,40}(입니다|이에요|예요|드립니다|드릴게요|했습니다|겠습니다|했어요)|(필요|원|궁금)하시면|(말씀해|알려) ?주(세요|시면)|(작성해|정리해|도와|만들어|다듬어|수정해) ?드(리|렸|릴)|^(아래는|다음은) .{0,40}(초안|보고서|예시|버전|글)(입니다|이에요|예요)|도움이 되(길|셨|었으면)|AI 언어 모델|^(혹시 |더 |추가로 )?(필요|원|궁금)하(시)?면 .{0,60}(줘|줄게|줄까|주세요|드릴게요|드릴까요|말해|알려)|(고쳐|바꿔|줄여|늘려|다듬어|만들어|정리해|써) ?(줄게|줄까|드릴까요)|복사해(서)? (붙여|쓰면)/;
const MARKS =
  /\*\*|^\s*(?:-{3,}|\*{3,}|_{3,})\s*$\n?|^#{1,4}\s+(?=\(?\d{1,2}[.)]\s)|(?:\d\uFE0F?\u20E3\s?|[\u{1F300}-\u{1FAFF}\u2705\u274C\u2728\u2B50\u27A1\u2714\u2716\u2757\u2753]\uFE0F?\s?)|【(?:\d|turn)[^가-힣】\n]{0,40}】|\uE200[^\uE201\n]*\uE201|(?<=[가-힣A-Za-z)]\.?)(?:\[\d{1,2}\])+(?!\()|:contentReference\[[^\]\n]*\]\{[^}\n]*\}|[?&]utm_source=(?:chatgpt\.com|openai)/gmu;

/* ---------- 칸이 비었을 때 물어볼 말 ---------- */

const EMPTY: [RegExp, string, string, string, (1 | 2 | 3)?][] = [
  [/AI 활용/, "", "", ""],
  [/^(과목|단원)/, "무슨 과목, 어느 단원이야?", "예: 통합과학 생태계", "{}이다"],
  [/성취기준/, "수업 목표 중 어디랑 이어져?", "예: 생태계 평형이 깨지는 까닭을 설명할 수 있다", "{}과/와 이어진다"],
  [/강점|장점/, "친구들이 너한테 잘한다고 한 게 뭐야?", "예: 회의 때 말을 정리해 줘서 고맙다고 했어", "{}"],
  [/동아리/, "무슨 동아리에서 뭘 했어?", "예: 과학 실험 동아리에서 물 정화 장치를 만들었어", "{}을/를 했다"],
  [/개념/, "수업에서 배운 어떤 개념이랑 이어져?", "예: 통합과학 시간에 배운 삼투 현상", "{}과/와 이어진다"],
  [/근거/, "왜 그렇게 생각해? 근거는 뭐야?", "예: 세 번 다 소금물 쪽 싹이 늦게 텄어", "{} 때문에 그렇게 생각한다", 3],
  [/참고|출처/, "본 책, 기사, 사이트 이름이랑 주소를 적어 줘", "예: 국립수산과학원 누리집 https://…", "", 2],
  [/과제|조건/, "선생님이 꼭 넣으라고 한 게 뭐였어?", "예: 표 1개, 출처 2개, A4 2쪽", "조건은 {}이다"],
  [/예상 ?질문/, "제일 물어볼 것 같은 건 뭐야? 답도 같이", "예: 왜 3번만 쟀나요? 시간이 하루뿐이라서", "{}"],
  [/책 제목|지은이/, "책 제목이랑 지은이가 뭐야?", "예: 침묵의 봄, 레이첼 카슨", "{}"],
  [/가설/, "결과가 어떻게 나올 거라고 생각했어?", "예: 소금물이 진하면 싹이 늦게 틀 것 같았어", "{}이/가 궁금했다"],
  [/탐구 질문|생긴 질문/, "뭐가 제일 궁금했어?", "예: 비가 오면 버스가 왜 더 늦는지", "{}이/가 궁금했다"],
  [/한계|오차|고칠|아쉬/, "잘 안 된 거나 틀렸을 것 같은 데는 어디야?", "예: 온도를 똑같이 못 맞췄어", "{}이/가 아쉬웠다", 3],
  [/고른|선택/, "왜 그걸 골랐어?", "예: 생명과학 시간에 개미 얘기를 듣고 궁금해서", "{} 때문에 골랐다"],
  [/인상|기억/, "뭐가 제일 기억에 남았어? 왜?", "예: 3일 만에 첫 싹이 났을 때. 계속 안 나다가 나와서", "{}이/가 가장 기억에 남는다", 3],
  [/진로|희망/, "하고 싶은 일이랑 어디가 이어져?", "예: 식물 공장에서 물 줄 때를 정하는 일이랑", "{}과/와 이어진다", 3],
  [/^(?!.*결과와).*(해석|원인)/, "왜 그렇게 나왔다고 생각해?", "예: 소금물이 진해서 콩이 물을 못 빨아들인 것 같아", "{} 때문에 그렇게 나왔다", 3],
  [/동기|시작|궁금|계기|까닭|이유/, "언제, 뭐 때문에 궁금해졌어?", "예: 생명과학 시간에 먹이사슬 배우다가 궁금해졌어", "{} 때문에 궁금해졌다"],
  [/어려[웠운움]|힘들|해결/, "뭐가 어려웠고, 어떻게 풀었어?", "예: 전극이 자꾸 빠져서 테이프로 붙였어", "{}이/가 어려웠다"],
  [/칭찬|동료/, "누가 뭘 잘했어?", "예: 지은이가 표를 두 번 다시 확인했어", "{}이/가 잘했다"],
  [/역할|맡은|한 일|기여/, "네가 직접 한 건 뭐야?", "예: 전극 꽂고 값 적는 거 했어", "{}을/를 맡았다"],
  [/변인/, "뭘 바꾸고, 뭘 똑같이 뒀어?", "예: 소금물 농도만 바꾸고 온도는 25℃로 똑같이 뒀어", "{}을/를 바꾸었다"],
  [/준비물|재료/, "뭘 썼어? 양도 같이", "예: 콩 30개, 소금, 비커 3개", "{}"],
  [/방법|과정|순서|알아봤/, "어떤 순서로 했어? 몇 번 했어?", "예: 콩을 10개씩 나눠서 물을 주고 5일 봤어. 3번 했어", "{}을/를 했다"],
  [/결과|알아낸|자료/, "제일 중요한 숫자나 사실 하나는 뭐야?", "예: 소금물 2%에서는 10개 중 4개만 싹이 텄어", "가장 중요한 결과는 {}이다"],
  [/느낀|배우|배운|알게|달라|생각|해석|변화/, "하기 전이랑 생각이 뭐가 달라졌어?", "예: 숫자가 나와도 바로 믿으면 안 된다는 거", "{}을/를 알게 되었다", 3],
  [/더 찾아본|찾아본 것/, "책 말고 더 찾아본 게 있어?", "예: 같은 주제를 다룬 신문 기사 한 편", "{}을/를 더 찾아보았다"],
  [/다음|더 |후속|계획|싶은/, "이거 다음에 딱 하나만 더 해 본다면?", "예: 다른 식물로도 재 볼 거야", "다음에는 {}을/를 해 볼 것이다", 3],
  [/제목|주제/, "한 문장으로, 뭘 알아본 거야?", "예: 소금물이 진하면 콩 싹이 늦게 트는지", "{}을/를 알아보았다"],
  [/과목|단원|교과/, "무슨 과목, 어느 단원이야?", "예: 통합과학 생태계", "{}이다"],
  [/활동|이름|날짜/, "언제, 뭘 한 거야?", "예: 5월 학급 회의에서 급식 줄 순서를 바꿨어", "{}을/를 했다"],
  [/요약|핵심|내용/, "제일 중요한 내용 하나만 말하면?", "", "{}이다", 3],
  [/결론/, "그래서 답이 뭐였어?", "예: 소금물이 진할수록 싹이 늦게 텄어", "결론은 {}이다"],
];
const emptyAsk = (title: string) => EMPTY.find(([re]) => re.test(title)) ?? [/./, "여기에는 뭘 쓰려고 했어?", "", "{}이다"];

/** 빈 칸에 흐리게 띄울 말: 뭘 쓰면 되는지와 예시 (components/DocEditor.tsx). AI 활용 칸처럼 소제목이 이미 말해 주면 "" */
export function writeHint(title: string) {
  const m = EMPTY.find(([re]) => re.test(title));
  if (!m) return "여기에 쓰면 돼요";
  return m[1] && m[2] ? `${m[1]} (${m[2]})` : m[1];
}

/* ---------- 찾기 ---------- */

type Line = { text: string; start: number; title: boolean; block: boolean }; // block: 표, 그래프, 사진 줄
type Sec = { title: string; from: number; lines: Line[] };

function sentencesOf(line: string, start: number) {
  const lead = line.match(/^\s*(?:[-•*·–]\s+|\(?\d{1,2}[.)]\s+|[①-⑳]\s*)?/)![0].length;
  return [...line.slice(lead).matchAll(/\S(?:[^.!?]|[.!?](?!\s|$|["'”’)]\s))*(?:[.!?]+["'”’)]*)?/g)].map((m) => ({
    text: m[0].trimEnd(),
    start: start + lead + m.index!,
  }));
}

const RECORD_KINDS = ["selfeval", "setuk", "autonomy", "club", "career", "behavior"];

/** AI가 더 물은 것 (lib/gapAi.ts) */
export type Extra = { quote: string; ask: string; hint: string; why?: string; replace?: boolean }; // replace: 막연한 문장을 답으로 바꿔 넣기

/** added: 받은 글에 AI가 보탠 것 (lib/added.ts), more: 채점 기준표에 있는 것 (lib/rubric.ts 의 rubricNeeds) */
export function findGaps(text: string, kind: string, hidden: ReadonlySet<string> = new Set(), extra: Extra[] = [], added: readonly string[] = [], more: readonly Need[] = []): Gap[] {
  const out: Gap[] = [];
  const std = standardOf(kind);
  const secs: Sec[] = [{ title: "", from: 0, lines: [] }];
  const blocks = blockLines(text);
  const heads = headingLines(text);
  let pos = 0;
  for (const [i, l] of text.split("\n").entries()) {
    const line = { text: l, start: pos, title: heads.has(i), block: blocks.has(i) || isMarker(l) };
    pos += l.length + 1;
    if (line.title) secs.push({ title: l.trim().replace(/^#{1,3}\s/, ""), from: Math.min(pos, text.length), lines: [] });
    else secs[secs.length - 1].lines.push(line);
  }
  const bodyOf = (s: Sec) => s.lines.map((l) => l.text).join("\n").trim();
  const body = secs.map(bodyOf).filter(Boolean).join("\n");
  const tone = toneOf(body, RECORD_KINDS.includes(kind) ? "eum" : "da");
  const seen = new Map<string, number>();
  const add = (g: Gap) => {
    const n = seen.get(g.id) ?? 0;
    seen.set(g.id, n + 1);
    if (n) g.id += `#${n}`;
    if (!hidden.has(g.id)) out.push(g);
  };

  // AI가 남긴 말과 기호: 한꺼번에 지운다
  const cuts: [number, number][] = [];
  const chat: string[] = [];
  for (const l of secs.flatMap((s) => s.lines)) {
    if (l.block) continue;
    const xs = sentencesOf(l.text, l.start);
    const mine = xs.filter((x) => CHATTY.test(x.text));
    if (!mine.length) continue;
    chat.push(...mine.map((x) => x.text));
    const end = l.start + l.text.length;
    // 줄이 통째로 비면 줄바꿈과 그 아래 빈 줄까지
    if (mine.length === xs.length) cuts.push([l.start, end + (text.slice(end).match(/^\n(\s*\n)?/)?.[0].length ?? 0)]);
    else for (const x of mine) cuts.push([x.start, x.start + x.text.length + (text[x.start + x.text.length] === " " ? 1 : 0)]);
  }
  for (const m of text.matchAll(MARKS))
    if (!cuts.some(([a, b]) => m.index! < b && m.index! + m[0].length > a)) cuts.push([m.index!, m.index! + m[0].length]);
  if (cuts.length)
    add({
      id: "left", group: 0, why: "", hint: chat.slice(0, 2).join(" "), quote: "", start: cuts[0][0], cuts,
      ask: `AI가 남긴 ${chat.length ? "말" : ""}${chat.length && cuts.length > chat.length ? "과 " : ""}${cuts.length > chat.length ? "기호" : ""} ${cuts.length}곳`,
    });

  const hits = new Map<string, number>();
  const over: { g: Gap; to: number; n: number }[] = [];
  for (const [i, s] of secs.entries()) {
    const own = bodyOf(s);
    // 비어 있는 칸
    if (s.title && !own) {
      const next = secs[i + 1];
      const [, ask, hint, frame, group] = emptyAsk(s.title);
      if (ask && (!next || HEADING_STYLE(next.title) === HEADING_STYLE(s.title)))
        add({
          id: "empty:" + s.title, group: group ?? 1, why: "", ask, hint, quote: "", start: s.from, place: s.title,
          make: (a) => (frame ? toSentence(a, tone, frame) : a.trim()),
        });
      continue;
    }
    // 칸마다 정해진 글자 수
    const lim = limitOf(s.title);
    const n = s.lines.reduce((k, l) => k + (l.block ? 0 : l.text.trim().length), 0);
    if (lim && (n > lim.max || n < lim.min)) {
      add({
        id: `length:${s.title}`, group: 3, why: n > lim.max ? `${n - lim.max}자 넘었어요.` : `${lim.min - n}자 모자라요. 이 칸의 질문에 답하면 늘어나요.`,
        ask: `지금 ${n}자예요. ${lim.max === Infinity ? `${lim.min}자부터` : lim.min ? `${lim.min}~${lim.max}자` : `${lim.max}자까지`} 쓰는 칸이에요.`,
        hint: "", quote: "", start: s.lines.find((l) => l.text.trim())!.start, place: s.title,
      });
      if (n > lim.max && out[out.length - 1]?.id.startsWith("length:")) over.push({ g: out[out.length - 1], to: secs[i + 1]?.from ?? text.length + 1, n });
    }
    if (/참고|출처|AI 활용/.test(s.title)) continue;

    for (const l of s.lines) {
      if (l.block) continue;
      const xs = sentencesOf(l.text, l.start);
      for (const [j, x] of xs.entries()) {
        // 빈칸
        const blanks = [...x.text.matchAll(BLANK)].filter((m) => m[1] === undefined || BLANK_WORD.test(m[1]) || m.index! > 0);
        for (const m of blanks) {
          const [ask, hint, group] = blankAsk((m[1] ?? m[2] ?? "").trim());
          add({
            id: `blank:${hash(x.text.slice(Math.max(0, m.index! - 14), m.index!) + m[0])}`, group, why: "안 채운 빈칸이에요", ask, hint, quote: x.text, start: x.start,
            note: group === 2 ? weakSource : undefined,
            make: (a) => {
              const rest = x.text.slice(m.index! + m[0].length);
              const unit = rest.match(UNIT)?.[0] ?? "";
              const w = nameOf(a) ?? a.trim().replace(/[.\s]+$/, "");
              const put = (word: string, tail: string) => x.text.slice(0, m.index) + word + fitJosa(word, tail);
              if (!unit) return put(w, rest);
              // 단위는 글에 있는 것을 쓴다: "25도" + "℃로" → "25℃로". 숫자가 아니거나 단위가 따로 있으면 답을 쓴다: "실온" + "℃로" → "실온으로"
              const nums = w.match(/\d[\d.,]*(?:\s?[~-]\s?\d[\d.,]*)?/g) ?? [];
              return nums.length === 1 ? put(/^약 /.test(w) ? `약 ${nums[0]}` : nums[0], rest) : put(w, rest.slice(unit.length));
            },
          });
        }
        if (blanks.length || x.text.length < 8 || CHATTY.test(x.text)) continue;
        for (const r of RULES) {
          const m = x.text.match(r.re);
          if (!m || r.not?.test(x.text) || r.unless?.test(own) || r.prev?.test(xs[j - 1]?.text ?? "") || r.next?.test(xs[j + 1]?.text ?? "")) continue;
          const k = hits.get(r.id) ?? 0;
          hits.set(r.id, k + 1);
          if (k < 2)
            add({
              id: `${r.id}:${hash(x.text)}`, group: r.group, why: r.why, ask: typeof r.ask === "string" ? r.ask : r.ask(m), hint: typeof r.hint === "string" ? r.hint : r.hint(m),
              quote: x.text, start: x.start, make: (a) => r.put(x.text, m, a, tone), note: r.group === 2 ? weakSource : undefined,
            });
          break;
        }
      }
    }
  }

  // 글자 수를 넘긴 칸: 누가 써도 똑같은 문장을 빼면 몇 자가 되는지
  for (const { g, to, n } of over) {
    const stock = out.filter((x) => x.why === SAME && x.start >= g.start && x.start < to);
    if (stock.length) g.why += ` 누가 써도 똑같은 문장 ${stock.length}개를 빼면 ${n - stock.reduce((k, x) => k + x.quote.length + 1, 0)}자예요.`;
  }

  // 이런 글에 꼭 있어야 하는데 어디에도 없는 것
  // 기준표가 있으면 기준표의 것을 먼저 묻고, "선생님이 정한 조건"은 묻지 않는다
  const needs = more.length ? [...more, ...std.needs.filter((n) => n.id !== "rule" && !more.some((m) => m.id === n.id))] : std.needs;
  const own = careerNeeds(kind).filter((n) => !needs.some((m) => m.id === n.id));
  if (body.replace(/\s/g, "").length >= 120)
    for (const need of [...needs, ...own]) {
      const said = need.has.test(body) || [...hits.keys()].some((r) => COVERS[r] === need.id); // 글에 있거나, 문장에서 이미 물었다
      // 그 칸이 비어 있으면 "비어 있는 칸"으로 묻는다
      if (said || secs.some((s) => s.title && (bodyOf(s) ? need.title : need.where)?.test(s.title))) continue;
      const s = secs.find((x) => x.title && need.where.test(x.title)) ?? secs.filter((x) => !/참고|출처|AI 활용/.test(x.title) && bodyOf(x)).pop()!;
      const last = s.lines.filter((l) => l.text.trim()).pop()!;
      add({
        id: `need:${need.id}`, group: need.group ?? 1, why: need.why, ask: need.ask, hint: need.hint, quote: "", start: last.start + last.text.trimEnd().length, place: s.title,
        make: (a) => (/[.!?]$/.test(last.text.trimEnd()) && !last.block ? " " : "\n") + (need.frame ? toSentence(a, tone, need.frame) : a.trim()),
      });
    }

  for (const x of extra) {
    const start = x.quote ? text.indexOf(x.quote) : -1;
    if (start >= 0) add({ ...x, id: `ai:${hash(x.quote + x.ask)}`, group: 1, why: x.why ?? "AI가 더 물었어요", start, make: (a) => (x.replace ? toSentence(a, tone) : `${x.quote} ${toSentence(a, tone)}`) });
  }

  // 받은 글에만 있는 것. 숫자는 한 문장에 있는 것끼리 묶어서 묻는다
  const sure = new Set([...hidden].filter((id) => id.startsWith("new:")).flatMap((id) => id.slice(4).split(JOIN)));
  const fresh = new Map<string, { x: { text: string; start: number }; type: AddedKind; all: string[] }>();
  const said = secs.flatMap((s) => s.lines).filter((l) => !l.block).flatMap((l) => sentencesOf(l.text, l.start));
  for (const a of added) {
    const [type, what] = partsOf(a);
    const re = wordRe(what);
    const x = NEW[type] && !sure.has(a) && said.find((s) => re.test(s.text));
    if (!x) continue;
    const key = type === "수" ? `수 ${x.start}` : a;
    if (!fresh.has(key)) fresh.set(key, { x, type, all: [] });
    fresh.get(key)!.all.push(a);
  }
  for (const { x, type, all } of fresh.values()) {
    const words = all.map((a) => partsOf(a)[1]);
    add({
      id: "new:" + all.join(JOIN), group: 1, sure: true, why: "AI가 보탠 거예요. 받기 전 글에는 없었어요", quote: x.text, start: x.start,
      ask: `‘${words.join("’, ‘")}’, ${NEW[type].ask}`, hint: NEW[type].hint, note: type === "출처" ? weakSource : undefined,
      make: (y) => corrected(x.text, type, words, y, tone),
    });
  }

  const order = (g: Gap) => (g.id.startsWith("new") ? -1 : g.id.startsWith("blank") ? 0 : g.id.startsWith("need") ? 2 : g.id.startsWith("empty") ? 3 : 1);
  return out.sort((a, b) => a.group - b.group || order(a) - order(b) || a.start - b.start);
}

const JOIN = "｜";
const wordRe = (w: string) => new RegExp(`(?<![\\d.])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?!\\d)`);

/** 받은 글에만 있던 것(words)을 답으로 바꾼다 */
function corrected(s: string, type: AddedKind, words: string[], answer: string, tone: Tone): string {
  const swap = (from: string, old: string, word: string) => {
    const m = from.match(wordRe(old));
    return m ? splice(from, m.index!, m[0].length, word) : from;
  };
  const withUnit = (w: string, old: string) => (/^[\d.,~]+$/.test(w) ? w + old.replace(/^[\d.,]+/, "") : w);
  if (type === "출처") return swap(s, words[0], sourceName(answer));
  const nums = numbersIn(answer);
  if (words.length > 1 && nums.length) {
    // 숫자가 여럿이면 개수가 같을 때는 차례대로, 아니면 가장 가까운 것을 바꾼다
    const far = (w: string, v: string) => Math.abs(Math.log((Number(numbersIn(w)[0]?.value) || 1e-9) / (Number(v) || 1e-9)));
    return nums.reduce((t, n, i) => {
      const old = nums.length === words.length ? words[i] : words.reduce((a, b) => (far(b, n.value) < far(a, n.value) ? b : a));
      return swap(t, old, n.unit ? n.text : withUnit(n.value, old));
    }, s);
  }
  // 지어낸 문장이 짧으면 문장으로 한 답이 그 문장을 대신한다. 길면 우리 글이 섞여 있으니 그 낱말만 바꾼다
  const long = s.length > 40;
  const item = !/[다요함음임됨]\.?$/.test(s.trim()); // "- 전자저울"처럼 이름만 적은 줄
  const name =
    words.length > 1 ? "" : type === "수" ? (amountOf(answer) ?? nameOf(answer) ?? clean(answer)) : isPiece(answer) ? clean(answer) : long || item ? nameOf(answer)?.replace(/(으로만|로만|에서만|에만|만|에| 시간| 수업)$/, "") : "";
  return name ? swap(s, words[0], type === "수" ? withUnit(name, words[0]) : name) : (long ? s + " " : "") + toSentence(answer, tone);
}

/** 받은 글에만 있는 것을 묻는 말 */
const NEW: Record<AddedKind, { ask: string; hint: string }> = {
  수: { ask: "진짜 이 숫자야?", hint: "아니면 맞는 숫자" },
  출처: { ask: "진짜 본 거야?", hint: "아니면 진짜 본 곳" },
  활동: { ask: "진짜 있었던 일이야?", hint: "아니면 진짜로 한 것" },
  직업: { ask: "네가 한 말이야?", hint: "아니면 네가 생각한 말" },
  과목: { ask: "이 과목 맞아?", hint: "아니면 맞는 과목" },
};

export const ruleOf = (id: string) => id.split(/[:#]/)[0];
/** AI가 보탠 것을 묻는 질문(new:) 하나에 든 것들 */
export const wordsOf = (id: string) => id.slice(4).split("｜");

/** 글에서 [from, to) 를 next 로 */
export type Edit = [from: number, to: number, next: string];

/** 빈 곳 하나를 next 로 채운다. ""이면 그 문장을 뺀다. 문장이 그새 바뀌었으면 null */
export function editsFor(text: string, kind: string, id: string, next: (g: Gap) => string, extra: Extra[] = [], added: readonly string[] = [], more: readonly Need[] = []): Edit[] | null {
  const g = findGaps(text, kind, undefined, extra, added, more).find((x) => x.id === id);
  if (!g) return null;
  if (g.cuts) return g.cuts.map(([a, b]) => [a, b, ""]);
  let s = next(g);
  if (s && g.id.startsWith("empty:")) {
    // 소제목 바로 아래 줄에, 다음 소제목과는 한 줄 띄우고
    if (g.start > 0 && text[g.start - 1] !== "\n") s = "\n" + s;
    if (text[g.start] === "\n" && text[g.start + 1] !== "\n" && g.start + 1 < text.length) s += "\n";
  }
  let a = g.start;
  let b = a + g.quote.length;
  if (!s) {
    // 문장을 빼고 남는 띄어쓰기, 빈 줄도 같이
    while (text[b] === " ") b++;
    const lineStart = a === 0 || text[a - 1] === "\n";
    if (lineStart && text[b] === "\n") b++;
    else if (!lineStart && (b >= text.length || text[b] === "\n")) while (text[a - 1] === " ") a--;
  }
  return [[a, b, s]];
}

/** 답을 넣은 자리가 같은 규칙에 또 걸리면 다시 묻지 않는다. after: 넣은 뒤의 글, 돌려주는 것은 묻지 않을 id */
export function againIn(after: string, kind: string, g: Gap, [from, , text]: Edit, hidden: ReadonlySet<string>, extra: Extra[] = [], added: readonly string[] = [], more: readonly Need[] = []): string[] {
  if (g.cuts) return [];
  return findGaps(after, kind, hidden, extra, added, more)
    .filter((x) => ruleOf(x.id) === ruleOf(g.id) && (!g.sure || wordsOf(x.id).every((w) => wordsOf(g.id).includes(w))) && (x.quote ? x.start >= from - 1 && x.start <= from + text.length : x.id === g.id))
    .map((x) => x.id);
}

/** 새로 넣는 자리는 앞 글과 이어지게 띄어쓰기나 줄바꿈을 붙인다 */
export const spaced = (next: (g: Gap) => string) => (g: Gap) => (g.quote || !g.make ? next(g) : (g.make("").match(/^\s*/)?.[0] ?? "") + next(g).trimStart());

/** 뒤에서부터 고쳐야 앞 자리가 안 밀린다. 같은 자리에 둘이면 적은 순서대로 놓이게 나중 것부터 */
export const fromBack = (edits: Edit[]) => [...edits].reverse().sort((x, y) => y[0] - x[0]);
export const applyEdits = (text: string, edits: Edit[]) =>
  fromBack(edits).reduce((t, [a, b, s]) => t.slice(0, a) + s + t.slice(b), text);

/** 서버에 보낼 바꾸기: 글에 한 번만 나오는 조각이 되도록 앞뒤를 넓힌다 */
export function uniqueEdit(text: string, [from, to, next]: Edit) {
  let a = from;
  let b = to;
  const many = () => a === b || text.indexOf(text.slice(a, b)) !== text.lastIndexOf(text.slice(a, b));
  while (many() && (a > 0 || b < text.length)) {
    a = Math.max(0, a - 20);
    b = Math.min(text.length, b + 20);
  }
  return { find: text.slice(a, b), replace: text.slice(a, from) + next + text.slice(to, b) };
}

/** AI가 이은 문장에 원래 문장에도 답에도 없던 숫자가 있으면 알려 준다 */
export const newNumbers = (source: string, out: string) =>
  [...new Set(out.match(/\d+(?:[.,]\d+)*/g) ?? [])].filter((n) => !source.includes(n));

/* ---------- 진로 연결, 후속 탐구 (주제 찾기와 같이: lib/topics.ts) ---------- */

/** 설정이나 주제 찾기에서 이 브라우저에 둔 희망 진로 (lib/topics.ts 의 CAREER_KEY). 서버에서는 "" */
function myCareer() {
  try {
    return (globalThis.localStorage?.getItem("ai42-career") ?? "").split(/\s*,\s*/)[0].trim();
  } catch {
    return "";
  }
}

/** 탐구 글에 진로와 이어지는 말, 다음에 할 일이 없으면 묻는다. 진로를 알면 묻는 말에 그 이름을 */
const CAREER_KINDS = ["report", "inquiry", "experiment", "reading", "assessment", "setuk", "selfeval"];
function careerNeeds(kind: string): (Omit<Need, "group"> & { group: 3 })[] {
  if (!CAREER_KINDS.includes(kind)) return [];
  const c = myCareer();
  return [
    {
      id: "career",
      // 진로 이름은 넣지 않는다: 서버(진로 모름)와 브라우저에서 빈 곳 수가 같게
      has: /진로|장래|희망|되고 ?싶|꿈[이을은]|직업|전공|학과|분야(로|에서|에)|관심[이을]? ?(있|생|많|가)/,
      why: "진로와 이어지는 말이 없어요",
      ask: c ? fillFrame("이 탐구가 {}과/와 어떻게 이어지나요?", c) : "이 탐구가 내 진로와 어떻게 이어지나요?",
      hint: c ? `예: ${c}에서도 이렇게 재고 비교하는 일이 있어요` : "예: 약의 농도를 맞추는 일과 닮았어요",
      where: /진로|느낀|배운|달라|결론|생각/,
      title: /진로/,
      frame: "{}과/와 이어진다",
      group: 3,
    },
    {
      ...NEED.next,
      has: /후속|다음에|앞으로|더 (알아|해|재) ?보|이어서|계획|싶|[볼할잴] 것이|[볼할잴] 것임/,
      why: "후속 탐구가 없어요",
      ask: c ? fillFrame("{} 쪽으로 하나만 더 알아본다면 뭘 해 볼래?", c) : "이어서 딱 하나만 더 해 본다면?",
      hint: "예: 다른 농도로도 재 보기",
      group: 3,
    },
  ];
}

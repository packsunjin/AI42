import type { Extra } from "./gaps";

/*
 * 평가요소 보기. 서버 없이 이 브라우저에서 규칙으로만 본다.
 * 기준: 공개된 학생부종합전형 공통 평가요소(학업역량, 진로역량, 공동체역량). 글로 보이는 항목만 본다.
 * 학업성취도, 교과 이수와 성취도는 성적과 과목 선택에서 나오므로 보지 않는다.
 */

export type Item =
  | "motive" | "design" | "data" | "interpret" | "limit" | "next" // 탐구력
  | "attitude" // 학업태도
  | "career" // 진로 탐색 활동과 경험
  | "team" | "care" | "duty" | "lead" // 공동체역량
  | "growth"; // 달라진 것 (여러 역량에 걸침)

export type Area = "학업역량" | "진로역량" | "공동체역량";

type Info = { name: string; area: Area; ask: string; hint: string };

export const ITEMS: Record<Item, Info> = {
  motive: { name: "동기와 질문", area: "학업역량", ask: "이 주제가 궁금해진 때가 언제였어?", hint: "수업, 뉴스, 집에서 본 것" },
  design: { name: "설계와 방법", area: "학업역량", ask: "무엇을 바꾸고 무엇을 같게 했어?", hint: "바꾼 것, 같게 둔 것, 몇 번" },
  data: { name: "자료와 수치", area: "학업역량", ask: "직접 재거나 센 값 하나는?", hint: "숫자와 단위" },
  interpret: { name: "해석", area: "학업역량", ask: "그 결과가 왜 나왔다고 생각해?", hint: "네 생각 한 줄" },
  limit: { name: "한계와 수정", area: "학업역량", ask: "잘 안 된 것 하나와 그때 바꾼 것은?", hint: "처음 방법, 바꾼 방법" },
  next: { name: "후속 탐구", area: "학업역량", ask: "다시 한다면 무엇을 바꿔 볼 거야?", hint: "바꿀 조건 하나" },
  attitude: { name: "학업태도", area: "학업역량", ask: "이 활동과 이어진 수업 내용은 뭐였어?", hint: "과목, 배운 개념" },
  career: { name: "진로 탐색", area: "진로역량", ask: "이 활동이 네가 하고 싶은 일과 어떻게 이어져?", hint: "관심 분야, 찾아본 것" },
  team: { name: "협업과 소통", area: "공동체역량", ask: "너는 무엇을 맡았고 누구와 나눴어?", hint: "맡은 일, 같이 정한 것" },
  care: { name: "나눔과 배려", area: "공동체역량", ask: "누구를 어떻게 도왔어?", hint: "누구, 무엇을" },
  duty: { name: "성실성과 규칙준수", area: "공동체역량", ask: "빠지지 않고 지킨 것은?", hint: "몇 번, 며칠 동안" },
  lead: { name: "리더십", area: "공동체역량", ask: "네가 먼저 제안하거나 정한 것은?", hint: "무엇을 제안했는지" },
  growth: { name: "달라진 점", area: "공동체역량", ask: "처음과 끝에 달라진 것 하나는?", hint: "처음 생각, 바뀐 생각" },
};
// 달라진 점은 공동체역량 자리에 두되 화면에서는 따로 보여도 된다

export const INQUIRY: Item[] = ["motive", "design", "data", "interpret", "limit", "next"];
/** 글 종류마다 있어야 할 항목. 리더십, 배려, 성실성은 없어도 빈 곳으로 묻지 않는다 */
const NEED: Record<string, Item[]> = {
  report: [...INQUIRY, "attitude", "career", "team", "growth"],
  record: ["design", "data", "attitude", "career", "team", "growth"],
};

/* ---------- 규칙 ---------- */

const NUM = /\d|(?<!다시 )[한두세네]\s?(?:번|개|명|가지|줄|권|쪽|시간|문제|곳|사람|모둠|반)|다섯|여섯|일곱|여덟|아홉|열\s?(?:번|개|명|문제)|하루|매일|매주|일주일/;
const NAME = /(?:^|[\s(])[김이박최정강조윤장임한오서신권황안송류홍][가-힣][가-힣](?<![하되지어기이])(?=이가|이는|이와|이에게|이도|가 |는 |와 |과 |에게|한테|의 |,|\s대신|\s씨)/;
const QUOTE = /['"‘“][^'"’”]{2,}['"’”]/;
/** 몸으로 한 일: 재고, 세고, 바꾸고, 묻고, 만들고 */
const ACT = /(?:쟀|재 ?보|재서|측정|세[고어었]|셌|(?<!깨)달았|달아|적었|적어|기록|만들|바꿨|바꾸|바꿔|골랐|골라|물었|물어|질문했|찾아|찾았|읽고|읽었|들었|모았|나눠|나누|맡|정했|정하|정리했|올렸|붙였|붙임|빌려|날라|씻어|그렸|찍어|심었|담그|넣어|넣고|섞|비교|조사|관찰|실험|설문|인터뷰|발표|만나|방문|연습|고쳐|다시 풀|풀었)/;

/** 막연한 말이 있어도 이게 있으면 실제로 한 일로 본다 */
const STRONG = /쟀|셌|세어|(?<!깨)달았|만들었|만들어|바꿨|바꿔|골랐|물었|물어|빌려|날라|씻어|그렸|찍어|심었|담가|담그|붙였|적었|적어|올렸|건넸|여쭤|대조|대신|그래프|이해했다|적고/;
/** 구조만 알리는 문장: 어느 항목도 아니다 */
const FRAME = /^(?:준비물은|모둠원은|아래는|이 장에서는|이 보고서는|탐구 주제는|(?:실험 )?결과는 (?:표|그림) ?\d|(?:표|그림) ?\d+(?:은|는|에))|^측정은 [가-힣 ]+에서 했다/;

/** 누가 써도 같은 문장 (행동, 수치, 역할이 없는 말) */
const VAGUE =
  /중요성|소중함|필요성|깨달|느낄 수|느꼈|배울 수|배웠다|배웠습니다|알게 되|기를 수|길렀|키울 수|넓히|넓힐|넓혔|폭을|깊이를 더|깊이 있|깊은|성장|밑거름|자세|태도를 (?:지님|보임|가지)|태도가|능력이 (?:뛰어|탁월)|탁월|돋보|우수|다양한|폭넓|의미 있|값진|유익|뜻깊|기여|기대된|앞으로도|노력하겠|노력할 것|되겠다|싶다는 생각|신기했|흥미로웠|인식하|함양|고취|향상|증진|바탕으로|역량|시야|안목|열정|적극적|능동적|주도적|자기주도|성실하|충실히|원만|협동의|협력하며|배려하는|존중하는|따뜻한 (?:마음|성품)|고민해 보|생각해 보는|되돌아보|계기가|기회가|경험(?:이었|을 했|하였)|과정을 통해|통해 .{0,12}(?:알|배|깨|익히|얻)|익힐 수|익혔|얻을 수|얻었|순탄|이끌어 냄|돋보임|지님|발휘|키우고|다가설|시각을 기|유익|생활 습관|이해하는 데|심각성|경각심|호기심|의식을|가치를|체득|성찰|의의가|되새|추억|모색|포부|이바지|인재|성공적|원활|체계적|효과적|심도|책임감|리더십|사고력|관찰력|분석력|논리력|창의성|적성|구체화|성품|최선을|모습을 보|임하|도움이 되|시간이었|시간을 가|경험을 할|할 수 있었다|수 있었던|알 수 있었|의미를|진정한|여러 자료|지식을 확장|심화 학습|공동체|적용하는|해결하려는|확장하려는|실천으로/;

type Rule = [Item, RegExp];
const RULES: Rule[] = [
  ["motive", /궁금|알아보고 싶|확인하고 싶|알고 싶|해 보고 싶어|탐구 질문|가설은|의문|왜 .{1,20}(?:지|까)|(?:일|할|될|늘|줄)까[’\'"?]?|이 주제를|주제를 (?:정|골)|떠올려|에서 착안|재 보기로/],
  ["design", /조건|같게|똑같이|통제|변인|각각|쟀|재고|재 보|재서|측정|(?<!깨)달았|관찰|설문지|문항|비교했|비교하|묻고|묻어|담그|담가|심고|맞추려|맞췄|스톱워치|저울|온도계|자로|배지|백색 소음|분무기|대조|우연인지|세어|칸 수|받아 두|나누어 두고|나눠 (?:같은|보니)|풀게 했|잘라 보|늘렸다|기록했다|눈금|\d+(?:\.\d+)?\s?(?:%|cm|mm|mL|℃|g|kg|dB)/],
  ["data", /\d+(?:\.\d+)?\s?(?:%|cm|mm|m|초|분|시간|배|℃|도|g|kg|mL|L|dB|원|점)|평균|중 \d|\d+명(?:이|은)|가장 (?:길|짧|많|적|높|낮|빨|늦)|보다 .{0,10}(?:많|적|높|낮|길|짧|빨|느|깊|얕)|거의 그대로|확연히|상관계수|하나도 없|나왔다|나왔고/],
  ["interpret", /것으로 보인|것 같다|것 같았|때문|해석|분석|원인|결론 내|결론은|관계가|관계를|비례|가설대로|까닭|이유는|탓에|서 .{0,15}것이다|것이었다|의미한다|뜻한다|줄어든 것|늘어난 것|곡선|직선|수록|이해했다|연결해 설명/],
  ["limit", /아쉽|아쉬웠|한계|오차|못했|못 했|못해서|실수|영향이 있었을|영향을 줬|정확하지|부족했|문제가 있|문제점|처음에는|다시 (?:했|재|쟀|나눴|측정)|하기는 어렵|뿐이라|달라서 .{0,20}(?:찾|비교|다시)/],
  ["next", /다음에는|다음 탐구|다음번|후속|이어서 .{0,10}(?:알아|해 보|재)|볼 것이다|볼 계획|해 보고 싶다|더 알아보|확장해|넓혀 .{0,6}보|다시 한다면|기회가 되면/],
  ["attitude", /수업|시간에 배운|교과서|교과|선생님|질문했|강의|교양서|오답|복습|예습|미리 읽|공식|첨삭|피드백|수행평가|공책|문제집|단원|(?:국어|수학|영어|과학|물리|화학|생명과학|생물|지구과학|사회|윤리|역사|통합과학|보건|미술|음악|체육|정보|기술|가정|지리|경제)\s?(?:Ⅰ|Ⅱ)?\s?(?:시간|수업|과목|교과서)/],
  ["career", /꿈|진로|직업|되고 싶|희망하|희망 |학과|전공|관심이 (?:있|생)|관심 있|관심이 많|강연|직무|자격증|(?:의사|약사|간호|교사|변호사|기자|작가|엔지니어|분석가|연구원|과학자|디자이너|프로그래머|개발자|건축|예보관|정비사|복지사|영양사|공학|설계|계획 쪽|쪽에 관심)/],
  ["team", /모둠원|모둠끼리|각자|서로|함께|같이 (?:정|대조|읽|나눠|연습|풀|맞춰|따져)|댓글|단톡|채팅|화상|회의에서 정한|토의|토론|의견이 갈|의견을 (?:나누|모|받|정리)|역할을|하나씩 맡|나눠 맡|맡기로|넷이|셋이|둘이|부원끼리|질의응답|바꿔 (?:읽|보고)|친구가 .{0,15}(?:읽고|말해)|[가-힣]{2}이가 맡|이서연이|공유 (?:문서|시트)|말해 줘|의견을 듣/],
  ["care", /도와|돕|대신|빌려|알려 주|알려 줬|알려줬|가르쳐|설명해 주|어려워하|무서워하|못 구한|모자라|늦게 (?:온|합류)|에게 .{0,15}(?:줬|주었|건넸|나눠|말을 걸)|후배|봉사|다친|아파|챙겨|기다려|속도를 늦|여분|전학생|어르신|휠체어|따라오도록|볼 수 있게|먼저 말을/],
  ["duty", /빠지지 않|빠짐없이|하루도|매일(?! 같은)|매주|당번|지키|지켰|약속한|약속 시간|제자리|기록부|규정|규칙에|규칙대로|까지 (?:완성|올렸|냈)|하루 전|일찍 보내|지각|일정표대로|꾸준|마감 전|마저|주말에|청소|하루 안에/],
  ["lead", /모둠장|회장|부장|반장|대표|제안|자고 (?:했|해|정|제안)|하자고|안건|이끌|이끎|정하자|진행을 맡|계획을 세우|계획을 짜|말하게 하|나누자|공약|리허설|당번표|체크리스트|담당자를 정|역할을 정|역할을 나|사람마다|후보 .{0,6}적고|회의를 .{0,6}열|주도|할 일 (?:표|목록)|안내지|맞게 역할|설명을 맡/],
  ["growth", /처음에는.{0,40}(?:지금|이제|나중|뒤|끝)|전에는|달라졌|바뀌었|바뀐|고쳐 썼|고쳐 |다시 썼|할 수 있게 됐|하게 되었다|하게 됐|생각이 바뀌|알고 보니|뒤로는|이후로/],
];

/** 이 문장이 누가 써도 같은 말인지: 막연한 말이 있고 행동, 수치, 이름, 인용이 없다 */
export function isGeneric(s: string) {
  if (!VAGUE.test(s)) return false;
  if (NUM.test(s) || NAME.test(s) || QUOTE.test(s)) return false;
  // 막연한 말이어도 몸으로 한 일이 둘 이상이면 살린다
  return !STRONG.test(s);
}

/** 문장에 보이는 항목들. 누가 써도 같은 문장은 아무 항목도 채우지 않는다 */
export function itemsOf(s: string, generic = isGeneric(s)): Item[] {
  if (generic || FRAME.test(s.trim())) return [];
  return RULES.filter(([, re]) => re.test(s)).map(([k]) => k);
}

/** 구체적인 것(수치, 이름, 인용, 한 일)이 있는지 */
const concrete = (s: string) => NUM.test(s) || NAME.test(s) || QUOTE.test(s) || ACT.test(s);

/* ---------- 글 나누기 ---------- */

export type Sent = { text: string; start: number; items: Item[]; generic: boolean };

/** 소제목, 표, 그림 줄은 빼고 문장만 */
export function sentences(text: string): Omit<Sent, "items" | "generic">[] {
  const out: { text: string; start: number }[] = [];
  let pos = 0;
  for (const line of text.split("\n")) {
    const at = pos;
    pos += line.length + 1;
    const t = line.trim();
    if (!t || /^#{1,6}\s|^\||^\[(?:표|그래프|사진)|^!\[/.test(t) || line.includes("\t")) continue;
    if (t.length <= 24 && !/[.!?다요음함임]$/.test(t)) continue; // 소제목
    const lead = line.match(/^\s*(?:[-•*·–]\s+|\(?\d{1,2}[.)]\s+|[①-⑳]\s*)?/)![0].length;
    for (const m of line.slice(lead).matchAll(/\S(?:[^.!?]|[.!?](?!\s|$|["'”’)]\s))*(?:[.!?]+["'”’)]*)?/g))
      out.push({ text: m[0].trimEnd(), start: at + lead + m.index! });
  }
  return out;
}

/* ---------- 보기 ---------- */

export type Ask = { item: Item | "generic"; quote: string; ask: string; hint: string };
export type Result = {
  sents: Sent[];
  count: Record<Item, number>;
  missing: Item[]; // 한 번도 안 보인 것
  weak: Item[]; // 보이긴 하지만 수치, 이름, 한 일이 없는 문장뿐인 것
  generic: Sent[];
  asks: Ask[];
};

/** gen: 누가 써도 같은 문장인지 (lib/criteriaModel.ts 의 genWith). 없으면 규칙 */
export function analyze(text: string, kind: "report" | "record" = "report", gen: (s: string) => boolean = isGeneric): Result {
  const sents = sentences(text).map((x) => {
    const generic = gen(x.text);
    return { ...x, generic, items: itemsOf(x.text, generic) };
  });
  const count = Object.fromEntries(Object.keys(ITEMS).map((k) => [k, 0])) as Record<Item, number>;
  const solid = new Set<Item>();
  for (const s of sents)
    for (const k of s.items) {
      count[k]++;
      if (concrete(s.text)) solid.add(k);
    }
  const need = NEED[kind];
  const missing = need.filter((k) => !count[k]);
  const weak = need.filter((k) => count[k] && !solid.has(k));
  const generic = sents.filter((s) => s.generic);

  const asks: Ask[] = [];
  // 누가 써도 같은 문장: 그 문장에 실제로 한 일을 묻는다
  for (const s of generic) asks.push({ item: "generic", quote: s.text, ask: "이 문장에서 네가 실제로 한 일 하나는?", hint: "언제, 무엇을, 몇 번" });
  // 빈 항목: 가장 가까운 문장 뒤에 붙도록 그 문장을 잡는다
  const real = sents.filter((s) => !s.generic);
  for (const k of [...missing, ...weak]) {
    const near = anchorFor(k, real);
    if (near) asks.push({ item: k, quote: near.text, ask: ITEMS[k].ask, hint: ITEMS[k].hint });
  }
  return { sents, count, missing, weak, generic, asks };
}

/** 빈 항목의 답을 붙일 문장: 탐구 순서에서 바로 앞 단계의 마지막 문장, 없으면 첫 문장이나 끝 문장 */
function anchorFor(k: Item, real: Sent[]): Sent | undefined {
  if (!real.length) return undefined;
  const i = INQUIRY.indexOf(k);
  for (let j = i - 1; j >= 0; j--) {
    const hit = real.filter((s) => s.items.includes(INQUIRY[j])).pop();
    if (hit) return hit;
  }
  return k === "motive" || k === "attitude" || k === "career" ? real[0] : real[real.length - 1];
}

/** 질문 흐름(lib/gaps.ts 의 extra)에 넣을 것. 막연한 문장은 셋까지, 나머지는 빈 항목. 많아야 max 개 */
export function criteriaExtras(text: string, kind: "report" | "record" = "report", max = 6, gen?: (s: string) => boolean): Extra[] {
  const asks = analyze(text, kind, gen).asks;
  const vague = asks.filter((a) => a.item === "generic").slice(0, 3);
  return [...vague, ...asks.filter((a) => a.item !== "generic")].slice(0, max).map(({ quote, ask, hint, item }) =>
    item === "generic" ? { quote, ask, hint, why: "평가요소: 할 일이 안 보이는 문장", replace: true } : { quote, ask, hint, why: `평가요소: ${ITEMS[item as Item]?.name ?? item}` },
  );
}

/** 역량 셋과 항목별 문장 수 (화면 요약용) */
export function summary(r: Result) {
  const areas: Area[] = ["학업역량", "진로역량", "공동체역량"];
  return areas.map((area) => ({
    area,
    items: (Object.keys(ITEMS) as Item[])
      .filter((k) => ITEMS[k].area === area)
      .map((k) => ({ item: k, name: ITEMS[k].name, n: r.count[k], state: r.missing.includes(k) ? "missing" : r.weak.includes(k) ? "weak" : r.count[k] ? "ok" : "none" })),
  }));
}

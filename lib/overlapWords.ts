import { fitJosa } from "./josa";

/*
 * 주제 겹침 (DB 없이 도는 부분). 제목과 탐구 질문의 낱말이 얼마나 겹치는지 보고,
 * 겹치면 다르게 갈 길(다른 변인, 다른 대상, 다른 방법, 진로 연결)을 규칙으로 고른다.
 */

/** 어느 주제에나 나오는 말 */
const DULL = new Set(
  ("따른 따라 대한 관한 위한 통한 이용한 이용 사용 어떻게 무엇 얼마나 정말 비교 변화 영향 관계 차이 실험 탐구 조사 분석 연구 효과 방법 주제 보고서 " +
    "우리 결과 가설 질문 알아보기 알아보 만들기 측정 관찰 정도 경우 때문 다른 여러 가지 사이 과정 원리 이해 특징 종류 문제 해결 활동 내용 이유 까닭 " +
    "있을까 없을까 될까 할까 클까 많을까 적을까 다를까 같을까 나타날까 높을수록 낮을수록 많을수록 적을수록 클수록 작을수록 생각 모습 부분 의미 수업").split(" "),
);
const JOSA = ["에서의", "으로의", "에서는", "으로는", "에서", "으로", "에게", "까지", "부터", "과의", "와의", "이란", "이라는", "에는", "의", "을", "를", "이", "가", "은", "는", "와", "과", "에", "로", "도", "만"];

/** 주제 글 → 낱말 모음 (조사를 떼고, 흔한 말은 뺀다) */
export function topicWords(text: string): Set<string> {
  const out = new Set<string>();
  for (const raw of text.match(/[가-힣]+|[A-Za-z][A-Za-z0-9]+/g) ?? []) {
    let w = /^[A-Za-z]/.test(raw) ? raw.toLowerCase() : raw;
    const j = JOSA.find((x) => w.endsWith(x) && w.length - x.length >= 2);
    if (j) w = w.slice(0, -j.length);
    else if (w.length === 2 && /[에을를은는]$/.test(w)) continue; // "손에", "남는"
    if (w.length < 2 || DULL.has(w) || DULL.has(raw) || /(까|수록|는지|을지|ㄹ지|했다|한다|하기|된다)$/.test(w)) continue;
    out.add(w);
  }
  return out;
}

/** 두 낱말이 같은 말인지 ("발효"와 "발효량"처럼 앞이 같아도) */
const same = (a: string, b: string) => a === b || (a.length >= 2 && b.length >= 2 && (a.startsWith(b) || b.startsWith(a)));

/** 겹치는 낱말 (a 쪽 글자로) */
export function shared(a: Set<string>, b: Set<string>): string[] {
  return [...a].filter((x) => [...b].some((y) => same(x, y)));
}

/** 비슷한 주제인지: 낱말 둘 이상이 겹치거나, 한쪽이 한 낱말뿐인데 그게 겹치면 */
export function isSimilar(a: Set<string>, b: Set<string>): boolean {
  if (!a.size || !b.size) return false;
  const n = shared(a, b).length;
  return n >= 2 || (n === 1 && Math.min(a.size, b.size) === 1);
}

export type Angle = { kind: "변인" | "대상" | "방법" | "진로"; label: string; text: string };

const VARS: [string, RegExp][] = [
  ["온도", /온도|기온|뜨거|차갑/],
  ["농도", /농도|진하/],
  ["빛의 세기", /빛|조명|햇빛|밝기/],
  ["pH", /ph|산성|염기/i],
  ["시간", /시간|기간|날짜/],
  ["습도", /습도|물기/],
  ["소리 크기", /소리|소음|음악/],
  ["색", /색|색깔/],
  ["양", /양|개수|횟수/],
  ["크기", /크기|넓이|길이/],
];
const TARGETS: [RegExp, string][] = [
  [/효모|이스트/, "유산균이나 누룩"],
  [/콩나물|새싹|식물|잎|씨앗|강낭콩/, "다른 식물 종"],
  [/학생|친구|청소년|고등학생/, "다른 학년이나 선생님"],
  [/물벼룩/, "플라나리아"],
  [/세균|미생물/, "곰팡이"],
  [/수돗물|빗물|생수|물/, "다른 물 (빗물, 생수)"],
  [/동네|지역|학교|급식/, "이웃 학교나 다른 지역"],
  [/휴대폰|스마트폰|sns|유튜브/i, "다른 매체 (책, 텔레비전)"],
  [/금속|철|구리/, "다른 금속"],
];

/**
 * 겹칠 때 다르게 갈 길. mine 은 내 주제 낱말, others 는 겹친 주제들의 글, career 는 내 진로 (없으면 "")
 * 다른 주제가 이미 쓴 변인과 대상은 피한다.
 */
export function anglesFor(mine: Set<string>, others: string[], career: string): Angle[] {
  const myText = [...mine].join(" ");
  const all = myText + " " + others.join(" ");
  const out: Angle[] = [];
  const myVar = VARS.find(([, re]) => re.test(myText));
  const free = VARS.filter(([, re]) => !re.test(all)).map(([v]) => v);
  if (free.length) {
    const v = free[0];
    out.push({ kind: "변인", label: "다른 변인", text: myVar ? `${myVar[0]} 대신 ${v}${fitJosa(v, "을")} 바꿔 보기` : `${v}${fitJosa(v, "을")} 바꾸는 변인으로 잡아 보기` });
  }
  const t = TARGETS.find(([re]) => re.test(myText));
  out.push({ kind: "대상", label: "다른 대상", text: t ? `같은 방법을 ${t[1]}에 해 보기` : "같은 방법을 다른 재료나 다른 무리에 해 보기" });
  const othersText = others.join(" ");
  const method = /설문|인터뷰|응답/.test(othersText)
    ? "설문 대신 직접 재는 실험이나 관찰로 확인하기"
    : /자료|통계|데이터|기사/.test(othersText)
      ? "공개 자료를 코드로 그래프나 모의실험으로 만들기"
      : "설문이나 공개 자료(통계청, 공공데이터포털)로 같은 질문 보기";
  out.push({ kind: "방법", label: "다른 방법", text: method });
  const key = [...mine][0] ?? "이 주제";
  out.push({
    kind: "진로",
    label: "진로 연결",
    text: career ? `${key}${fitJosa(key, "이")} ${career}에서 쓰이는 예를 찾아 결론에 잇기` : `${key}${fitJosa(key, "이")} 희망 진로에서 쓰이는 예를 찾아 결론에 잇기`,
  });
  return out;
}

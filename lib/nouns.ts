import { jong } from "./josa";

/*
 * 글에서 이름씨만 고른다. 형태소 분석기가 없으니 뒤에 붙은 조사를 보고 안다.
 * "농도가"는 이름씨지만 "붙는"은 아니다. 받침 뒤라면 "은"이 와야 하기 때문이다.
 */
const STRONG = ["으로부터", "에게서", "에서는", "에서도", "으로는", "이라는", "까지", "부터", "에서", "에게", "에는", "과의", "와의", "과는", "와는", "으로", "을", "를", "의", "와"];
const WEAK = ["은", "는", "이", "가", "에", "로"];
const AFTER_BATCHIM = /^(은|이|을|과|으로)/; // 받침 뒤에만 오는 조사
const AFTER_VOWEL = /^(는|가|를|와|로(?!부))/;
/** 어느 글에나 나오는 말 */
const DULL = new Set(
  ("실험 결과 탐구 활동 과정 내용 이유 까닭 생각 모두 전체 마지막 처음 다음 우리 저희 친구 친구들 선생님 학교 시간 사람 사람들 주제 문제 부분 방법 조사 보고서 발표 자료 확인 이용 사용 정도 가지 때문 경우 " +
    "하나 둘 오늘 어제 이번 지난 자신 스스로 서로 실제 사이 동안 이후 이전 앞으로 그대로 대부분 여러 모습 느낌 의미 필요 점수 단원 수업 교과서 교과 것 수 등 위 아래 안 밖 뒤 앞 중 후 전 이것 그것 여기 거기 하루 주변 역할 자체 각각 가운데 만큼 정말 매우 이곳 그곳").split(" "),
);

/** 낱말 → 몇 번 나왔는지. 이름씨인 것이 분명한 것만 */
export function nounsOf(text: string): Map<string, number> {
  const seen = new Map<string, { n: number; how: Set<string>; strong: boolean }>();
  const note = (w: string, how: string, strong: boolean) => {
    if (w.length < 2 || DULL.has(w) || jong(w[w.length - 1]) >= 18) return; // 았, 었, 있, 없 으로 끝나면 풀이말
    const x = seen.get(w) ?? { n: 0, how: new Set<string>(), strong: false };
    x.n++;
    x.how.add(how);
    x.strong ||= strong;
    seen.set(w, x);
  };
  for (const raw of text.match(/[가-힣]+|(?:[A-Z]{2,}|[A-Za-z][A-Za-z0-9]{2,})[가-힣]*/g) ?? []) {
    const josa = [...STRONG, ...WEAK].find((j) => {
      if (!raw.endsWith(j) || raw.length - j.length < 2) return false;
      const end = jong(raw[raw.length - j.length - 1]);
      return end < 0 || !((AFTER_BATCHIM.test(j) && end === 0) || (AFTER_VOWEL.test(j) && end > 0 && !(j === "로" && end === 8)));
    });
    note(josa ? raw.slice(0, -josa.length) : raw, josa ?? "", !!josa && STRONG.includes(josa));
    if (josa) note(raw, "", false); // "효과", "온도" 처럼 조사처럼 보이는 글자로 끝나는 이름씨
  }
  return new Map([...seen].filter(([, x]) => x.strong || x.how.size > 1).map(([w, x]) => [w, x.n]));
}

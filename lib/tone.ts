import { fillFrame, jong } from "./josa";

/*
 * 편한 말로 쓴 짧은 답을 글 말투로 바꾼다. "3번 쟀어 ㅋㅋ" → "3번 쟀다."
 * 형태소 분석기 없이 자주 쓰는 말끝만 다룬다. 틀릴 수 있어서, 넣기 전에 학생이 보고 고친다.
 */

/** 글의 말끝: 했다 | 했음, 함 | 했습니다 */
export type Tone = "da" | "eum" | "nida";

export function toneOf(text: string, fallback: Tone = "da"): Tone {
  const n = { da: 0, eum: 0, nida: 0 };
  for (const m of text.matchAll(/[가-힣]+(?=[.!?]*\s*(?:\n|$)|[.!?]+\s)/g)) {
    const w = m[0];
    if (/(니다|세요|에요|예요|어요|아요|해요)$/.test(w)) n.nida++;
    else if (/다$/.test(w)) n.da++;
    else if (w.length > 1 && jong(w[w.length - 1]) === 16) n.eum++;
  }
  const top = (Object.keys(n) as Tone[]).sort((a, b) => n[b] - n[a])[0];
  return n[top] ? top : fallback;
}

const afterL = (keep: string) => (m: string, c: string) => (jong(c) === 8 ? `${c} ${keep}` : m);

/** 붙여 쓴 말 띄어 쓰기: 한번씩, 못맞췄어, 봤을때, 뿌리는거, 할수있어 */
const respace = (s: string) =>
  s
    .replace(/(?<![가-힣])(한|두|세|네|다섯|여섯|일곱|여덟|아홉|열|몇|여러)(번|명|개|마리|장|그루|시간|달|잔|컵|병|가지|차례|배)(?=[가-힣]{0,2}(?:[\s,.?]|$))/g, "$1 $2")
    .replace(/(?<![가-힣])안(?=[했하한할함남날재좋]|나[누눔눴눠]|돼|됐|되|된|될|됨|됩|맞|줬|주[었지]|나[와왔오]|났|봤|가[고지서]|갔|왔|먹|썼|넣|잤|쟀|자라|자랐|커|컸|빠|생|들어|걸|끝|졌|찾|읽|배[웠워]|골|켜|켰|잡|뽑|꽂|바[꾸꿨꿔뀌]|놓|붙)/g, "안 ")
    .replace(/(?<![가-힣])못(?=해[봤봄보]|맞|쟀|재[고지서]|봤|보[고지]|줬|주[었지]|찾|읽|넣|먹|갔|가[고지서]|왔|오[고지]|끝|잡|뽑|꽂|들었|잤|썼|바[꾸꿨꿔]|놓|붙|구[했해하])/g, "못 ")
    .replace(/(번|회|명|개|일|주|달|분|시간|초|도|%|배|살)정도/g, "$1 정도")
    .replace(/([가-힣])때(?=[에까부마는도가의]?[가-힣]?(?:[\s,.]|$))/g, afterL("때"))
    .replace(/([는던은을할볼될갈올줄쓸잴낼난간본한인된런])거(?=[\s,.]|$)/g, "$1 거")
    .replace(/([는던은한인된본간난런])([게걸건])(?=[\s,.]|$)/g, "$1 $2")
    .replace(/([는은을할될볼갈올])줄(?=\s?[알몰])/g, "$1 줄")
    .replace(/(?<![실필철홀술])([가-힣])수(도|가|는)?\s?(?=[있없])/g, (m: string, c: string, j = "") => (jong(c) === 8 ? `${c} 수${j} ` : m))
    .replace(/([아어여해가와봐써돼워줘둬려겨져라나켜쳐펴커]야)(?=[되돼됐됨된될하해했함한할])/g, "$1 ")
    .replace(/(?<![가-힣])다시(?=[하해했함할한심재쟀])/g, "다시 ")
    .replace(/차이(?=[나남났날])/g, "차이 ")
    .replace(/고싶/g, "고 싶")
    .replace(/(?<=[가-힣][아어])보(?=[여였])/g, " 보") // 재밌어보여서
    .replace(/(관심|흥미|의미|시간|문제|차이|경험|자신)(?=[있없])/g, "$1 ")
    .replace(/(대회|수련회|축제|방학|학년|시험|수업|발표|행사|회의|활동|여행|체험)때/g, "$1 때")
    .replace(/([는던은을할볼될갈올줄쓸잴낼난간본한인된런])거(?=(보다|처럼|만|도|부터|까지)(?:[\s,.]|$))/g, "$1 것")
    .replace(/(?<=[가-힣])(?<![다아어해라펴려여켜꺼써])보다가/g, " 보다가") // 뉴스보다가
    .replace(/(과학|수학|국어|영어|사회|역사|물리학?|화학|정보|미술|음악|체육|가정|한국사|윤리|지리|경제|진로|동아리|수업)시간/g, "$1 시간");

/** 어림한 수: "한 25도쯤" → "약 25도", "한 두 배 정도" → "약 두 배" */
const about = (s: string) =>
  s
    .replace(/(^|\s)(?:한|대략)\s+(\d[^\s,?]*|(?:두|세|네|다섯|여섯|일곱|여덟|아홉|열|스무|서른|마흔|쉰|백)\s[^\s,?]+)(?:\s(?:쯤|정도))?(?=[\s,.?]|$)/g,
      (_, sp: string, n: string) => `${sp}약 ${n.replace(/(쯤|정도)(이었)?/, (_m, _a, v: string, at: number, all: string) => (!v ? "" : jong(all[at - 1]) > 0 ? "이었" : "였"))}`)
    .replace(/(^|\s)(\d[^\s,?]*?)\s?쯤(?=[\s,.?]|$)/g, "$1약 $2")
    .replace(/약 약 /g, "약 ");

/** 욕, 웃음, 줄임말, 빨리 치다 난 오타를 걷어 낸다 */
export function clean(answer: string): string {
  return about(respace(answer))
    .replace(/\p{Extended_Pictographic}|\uFE0F/gu, (c) => (/[\d#*©®™]/.test(c) ? c : ""))
    .replace(/[ㅋㅎㅠㅜㅡㄷㅇㄴ]{2,}|[\^;♡]+|[ㅋㅎㅠㅜ]+/g, "")
    .replace(/(?<!\d[^\s~]{0,3})~+|~+(?!\s*\d)/g, "") // 20~25도는 그대로
    .replace(/(\d)\s*(퍼센트|(?:퍼|프로)(?=[\s,.에로를가는은이]|$))/g, "$1%")
    .replace(/(?<=[가-힣])(?<![그이저노원바놀빨])래서(?=[\s,.]|$)/g, "라고 해서")
    .replace(/(?<=[가-힣])길래(?=[\s,.]|$)/g, "기에")
    .replace(/(씨|시)이?발|ㅅㅂ|ㅆㅂ|ㅂㅅ|병신|새끼|ㅅㄲ|좆|ㅈ같[가-힣]*/g, "")
    .replace(/(존나|졸라|ㅈㄴ|겁나|엄청|되게|개(?=(많|크|높|빨|느[리려]|어려|힘들)))게?\s*/g, "매우 ")
    .replace(/햇(?=[다어음는고지던네거])/g, "했")
    .replace(/됬/g, "됐")
    .replace(/([갓왓봣잇엇앗엿겟])(?=[다어음는고지던네거습])/g, (c) => String.fromCharCode(c.charCodeAt(0) + 1))
    .replace(/걍\s*/g, "")
    .replace(/^\s*(?:(?:아니[야요]?|아닌데요?|아뇨|음+|어+|응+|엄|그니까|그러니까|그게|뭐지|뭐더라)[,.…]*\s+)+(?=\S)/, "") // 말로 답하면 붙는 말
    .replace(/^그냥\s+(?=\S)/, "")
    .replace(/쌤/g, "선생님")
    .replace(/(^|\s)(쫌|좀)(?=\s)/g, "$1조금")
    .replace(/([가-힣A-Za-z0-9%])한테/g, "$1에게")
    .replace(/(?<![사파노자명벼])(이?)랑(?=\s)/g, (_, i: string, at: number, all: string) =>
      i || jong(all[at - 1]) > 0 ? "과" : "와",
    )
    .replace(/(^|\s)거(?=\s+(했|해|하|봤|배|알|느))/g, "$1것을")
    .replace(/(^|\s)거(?=[\s.]|$)/g, "$1것")
    .replace(/(?<=\s)걸(?=\s)/g, "것을")
    .replace(/(?<=\s)건(?=\s)/g, "것은")
    .replace(/(?<=[는던은한인된본간난런할볼될갈올]\s)게(?=\s)/g, "것이")
    .replace(/\s+/g, " ")
    .replace(/[\s.!?…,]+$/, "")
    .trim();
}

type Parsed =
  | { kind: "clause"; head: string; stem: string; verb?: boolean } // 3번 | 쟀, 물이 | 많, 싹이 | 트(verb)
  | { kind: "reason"; head: string } // 잎이 커서
  | { kind: "noun"; head: string }; // 3번, 10분씩

const clause = (head: string, stem: string, verb = false): Parsed => ({ kind: "clause", head, stem, verb });

/** 했, 쟀, 있, 없, 겠 뒤에 붙는 말끝 */
const AFTER_PAST =
  "더라고요 더라구요 거든요 는데요 던데요 습니다 다고요 더라고 더라구 더라 거든 는데 던데 어요 네요 지요 다고 어 음 슴 다 지 죠 네".split(" ");
export const HADA_ADJ =
  /(^|\s|[가-힣])(필요|중요|가능|비슷|부족|이상|궁금|확실|정확|복잡|간단|불편|위험|안전|깨끗|따뜻|신기|당연|충분|다양|뚜렷|일정|동일|안정적|애매|유명|저렴|간편|친숙|익숙|적당|풍부|유리|튼튼|건강|특이|독특|적합|용이|편리|신선|급|흔)$|(^|\s)(편|강|약|심|진|연|친)$/;
const ADJ = /(많|좋|같|작|높|낮|적|넓|좁|깊|얕|길|짧|싫|늦|밝|맑|굵|얇|멀|옳|싶|괜찮|귀찮)$/;
const VERB_A = /(먹|받|찾|맡|꽂|넣|놓|녹|얼|끓|섞|잡|붙|뽑|심|담|씻|만들|들|떨|열|닫|남|걸|풀|읽|앉|늘|줄|죽|않|썩|굳|깎|묶)$/;
/** 음으로 끝나는 이름씨 (움직임, 얼음) */
const NOUN_M = /(새봄|올봄|늦봄|얼음|처음|다음|마음|소음|녹음|모음|자음|믿음|웃음|걸음|울음|묶음|발음|움직임|모임|게임|책임|그림|아침|기침|지침|배움|사람|바람|시험|실험|경험|체험|점심|중심|관심|의심|핵심|느낌|삶|점|이름|여름|구름|기름|흐름|주름|버섯|시스템|프로그램|그램|알고리즘|리듬|처리량)$|(^|\s)(김|봄|힘|몸|땀|잠|섬|꿈|숨|춤|곰|뱀|짐|틈|맘|밤|팀|잼|감)$|(?<![아어러려나라져겨여해와워\s])감$/;
/** ~해, ~여 로 끝나는 이름씨 */
const NOUN_A = /(이해|피해|용해|분해|오해|방해|손해|올해|재해|공해|침해|저해|견해|동해|서해|남해|새해|참여|기여|부여|대여|고려|염려|배려|격려)$/;

/** ㅂ 받침이 숨은 말: 어려워, 어려움 → 어렵 */
const BIEUP = "(어려|쉬|무거|가벼|뜨거|차가|어두|두꺼|아름다|추|더|매|무서|가까|귀여|고마|즐거|시끄러|부드러|미끄러|싱거|안타까|[가-힣]스러|[가-힣]로)";
const BIEUP_END = new RegExp(BIEUP + "$");
const BIEUP_WO = new RegExp(BIEUP + "워$");
const BIEUP_UM = new RegExp(BIEUP + "움$");
const bieup = (a: string) => clause(a.slice(0, -2), String.fromCharCode(a.charCodeAt(a.length - 2) + 17));

/** 아/어 꼴 → 줄기: 커져 → 커지, 어려워 → 어렵, 나와 → 나오 */
function openStem(a: string): Parsed | null {
  if (NOUN_A.test(a)) return null;
  const cut = (n: number, add: string, verb = true) => clause(a.slice(0, -n), add, verb);
  const m = (re: RegExp) => re.test(a);
  if (m(/해$/)) return HADA_ADJ.test(a.slice(0, -1)) ? cut(1, "하", false) : cut(1, "하");
  if (m(/돼$/)) return cut(1, "되");
  if (m(/(^|\s)커$/)) return cut(1, "크", false);
  if (m(BIEUP_WO)) return bieup(a);
  const irr: [RegExp, number, string, boolean][] = [
    [/몰라$/, 2, "모르", true], [/달라$/, 2, "다르", false], [/빨라$/, 2, "빠르", false], [/골라$/, 2, "고르", true],
    [/올라$/, 2, "오르", true], [/잘라$/, 2, "자르", true], [/흘러$/, 2, "흐르", true], [/눌러$/, 2, "누르", true],
    [/나빠$/, 2, "나쁘", false], [/느려$/, 2, "느리", false], [/흐려$/, 2, "흐리", false], [/자라$/, 2, "자라", true],
    [/(^|[가-힣\s])나와$/, 2, "나오", true], [/(들어|가져|돌아)와$/, 1, "오", true], [/(들어|올라|내려|지나)가$/, 1, "가", true],
    [/(늘어|일어|나타)나$/, 1, "나", true], [/(알아|보)내$/, 1, "내", true],
  ];
  for (const [re, n, add, verb] of irr) if (m(re)) return cut(n, add, verb);
  const tail: Record<string, string> = { 져: "지", 쳐: "치", 켜: "키", 겨: "기", 려: "리", 여: "이", 써: "쓰", 꺼: "끄", 떠: "뜨", 봐: "보", 줘: "주", 둬: "두", 꿔: "꾸", 춰: "추", 눠: "누" };
  const t = tail[a[a.length - 1]];
  if (t) return cut(1, t);
  if (m(/[아어]$/) && jong(a[a.length - 2]) > 0) {
    const stem = a.slice(0, -1);
    if (ADJ.test(stem)) return clause("", stem);
    if (VERB_A.test(stem)) return clause("", stem, true);
  }
  return null;
}

const PAST: Record<string, string> = { 옴: "왔", 씀: "썼", 짐: "졌", 남: "났", 냄: "냈", 꿈: "꿨", 눔: "눴", 김: "겼", 림: "렸", 침: "쳤", 춤: "췄", 봄: "봤", 감: "갔", 줌: "줬", 뀜: "뀌었", 튐: "튀었", 뜸: "떴", 셈: "셌", 잼: "쟀", 뺌: "뺐", 둠: "뒀", 삼: "샀", 탐: "탔", 깸: "깼", 쏨: "쐈", 듦: "들었", 듬: "들었", 킴: "켰", 름: "" };

/** ㅁ 으로 끝나는 꼴 (높음, 달라짐, 나옴) */
/** -ㅁ 으로 끝난 그림씨: 빠름, 다름, 큼, 느림, 예쁨, 아픔, 쌈 */
const ADJ_M = /(빠|다|게으|서투|푸|무)름$|(나|바|예)쁨$|(아|슬|고)픔$|(느|흐)림$|(^|\s)큼$|비쌈$|(^|\s)쌈$/;

/** 이름씨와 꼴이 같은 움직씨: [지난 일, 늘 그런 일] */
const SAME: Record<string, [string, string]> = { 녹음: ["녹았", "녹"], 그림: ["그렸", "그리"], 잼: ["쟀", "재"], 봄: ["봤", "보"], 감: ["갔", "가"], 잠: ["잤", "자"], 춤: ["췄", "추"] };
/** 이어 주는 말처럼 끝나는 이름씨: 종이 그림, 올해 봄 */
const SAME_NOT = /^(올해|새해|이해|피해|방해|종이|아이|차이|높이|길이|넓이|깊이|놀이|나이|사이|고양이|오이|어린이|고기|사진|도로|경로|진로)$/;
const SAME_BY = /^(빨리|천천히|금방|바로|다|잘|못|안|거의|완전히|모두|전부|같이|함께|혼자|먼저|다시|또|계속|더|가장|제일|직접|일찍|늦게|오래|많이|조금|좀|금세|쉽게|겨우|결국)$/;

function mStem(a: string): Parsed | null {
  if (/[가-힣]봄$/.test(a) && !/(새|올|늦)봄$/.test(a)) return clause(a.slice(0, -1), "봤");
  if (BIEUP_UM.test(a)) return bieup(a); // 구하기 쉬움 → 쉽
  if (/([을를도]|다|직접|까지|같이|혼자) 그림$/.test(a)) return clause(a.slice(0, -1), "렸");
  if (/[을를] (느낌|배움)$/.test(a)) return clause(a.slice(0, -1), a.endsWith("낌") ? "꼈" : "웠"); // 중요하다는 것을 느낌
  if (/(안|못|자꾸|계속|잘) 움직임$/.test(a)) return clause(a.slice(0, -1), "였");
  // "소금이 많으면 늦게 남"처럼 늘 그렇다는 말은 지금 꼴로: 늦게 난다. "빠름", "큼"은 그림씨라 아래에서 (빠른다 ✗)
  if (/(면|수록) /.test(a) && jong(a[a.length - 1]) === 16 && !HADA_ADJ.test(a.slice(0, -1)) && !ADJ_M.test(a) && !/([음임]|(생각|예상|예측|추측|짐작)함)$/.test(a) && !NOUN_M.test(a.replace(/ (?=\S$)/, "")))
    return clause(a.slice(0, -1), String.fromCharCode(a.charCodeAt(a.length - 1) - 16), true);
  if (/ 남$/.test(a)) return clause(a.slice(0, -1), /(안|못|게|빨리|거의|싹이|잘|먼저|리가|새가|차이가?|열이|오류가|고장이?) 남$/.test(a) ? "났" : "남았");
  if (/( |^)[줌뀜둠]$|[을를이가에로씩번도] [튐뜸셈잼뺌삼탐깸옴감]$/.test(a)) return clause(a.slice(0, -1), PAST[a[a.length - 1]]); // 많이 줌 → 많이 줬
  // 이름씨와 꼴이 같은 움직씨: "얼음 빨리 녹음", "그래프로 그림", "가며 잼", "생각해 봄". 앞말이 어찌씨이거나 이어 주는 말이면 움직씨다
  const same = a.match(/(\S+) (녹음|그림|잼|봄|감|잠|춤)$/);
  const jam = same?.[2] === "잼" && !/^(딸기|사과|포도|블루베리|땅콩|과일|살구|귤|유자|복숭아|체리|오렌지|망고|무화과|토마토|밀크|우유)$/.test(same[1]); // 키 잼 → 키 쟀다, 딸기 잼은 그대로
  if (same && (jam || SAME_BY.test(same[1]) || (/[며고니면게히이가에로도아어여와워봐줘]$/.test(same[1]) && !SAME_NOT.test(same[1])) || (/해$/.test(same[1]) && same[1].length > 2))) {
    if (same[2] === "녹음" && /[을를]$/.test(same[1])) return clause(a, "했"); // 노래를 녹음 → 녹음했다
    const [past, now] = SAME[same[2]];
    return clause(a.slice(0, -same[2].length), /(면|수록) /.test(a) ? now : past, /(면|수록) /.test(a));
  }
  const end = jong(a[a.length - 1]);
  if (NOUN_M.test(a) || (end !== 16 && end !== 10)) return null;
  const cut = (n: number, add: string, verb = false) => clause(a.slice(0, -n), add, verb);
  if (end === 10) {
    // ㄻ 받침: 만듦 → 만들었다, 부풂 → 부풀었다, 앎 → 알았다. "면", "수록" 뒤에서는 늘 그렇다는 말: 줄어든다
    const l = put(a[a.length - 1], -2);
    if (/(면|수록) /.test(a)) return cut(1, l, true);
    const v = Math.floor(((l.charCodeAt(0) - 0xac00) % 588) / 28); // ㅏ 0, ㅗ 8
    return cut(1, l + (v === 0 || v === 8 ? "았" : "었"));
  }
  const sIrr = a.match(/(^|\s)(저|지|부)음$/); // ㅅ이 빠지는 말: 젓다 → 저음 → 저었다
  if (sIrr) return cut(2, sIrr[2] + "었");
  if (/야 [함됨]$/.test(a)) return cut(1, a.endsWith("함") ? "하" : "되", true); // 여러 번 해야 됨 → 해야 된다
  const now: [RegExp, string, boolean?][] = [
    [/자람$/, "라", true], [/(빨리|잘|쑥쑥|금방|많이) 큼$/, "컸"], [/(^|\s)큼$/, "크"], [/비쌈$|(값|가격)[이도은] ?쌈$|(^|\s)쌈$/, "싸"], [/(빠|다|게으|서투|푸|무)름$/, "르"], [/모름$/, "르", true],
    [/(나|바|예)쁨$/, "쁘"], [/(아|슬|고)픔$/, "프"], [/(느|흐)림$/, "리"], [/(키|채|피|비|세|태|깨|재|외|끼|메)움$/, "웠"], [/[주하오가시치보키]심$/, "셨"],
  ];
  for (const [re, add, verb] of now) if (re.test(a)) return cut(1, add, verb);
  if (/함$/.test(a)) return HADA_ADJ.test(a.slice(0, -1)) ? cut(1, "하") : cut(1, "했");
  if (/됨$/.test(a)) return cut(1, "됐");
  if (/(보|끓|높|줄|붙|먹|쓰|녹)임$/.test(a)) return cut(1, "였");
  if (/임$/.test(a)) return cut(1, "이");
  if (/힘$/.test(a)) return cut(1, "혔"); // 막힘
  const p = PAST[a[a.length - 1]];
  if (p && a.length > 1) return cut(1, p);
  if (/음$/.test(a) && jong(a[a.length - 2]) > 0) {
    const stem = a.slice(0, -1);
    if (ADJ.test(stem)) return clause("", stem);
    const v = Math.floor(((stem.charCodeAt(stem.length - 1) - 0xac00) % 588) / 28); // ㅏ 0, ㅗ 8
    return clause("", stem + (v === 0 || v === 8 ? "았" : "었"));
  }
  return null;
}

export function parse(answer: string): Parsed {
  const a = clean(answer).replace(/요$/, (y, at: number, all: string) => (/[아어여해돼와워줘봐죠네게]$/.test(all.slice(0, at)) ? "" : y));
  for (const e of AFTER_PAST) {
    if (a.endsWith(e) && [18, 20].includes(jong(a[a.length - e.length - 1]))) return clause("", a.slice(0, -e.length));
  }
  const will = !/(빨|달)래$/.test(a) && a.match(/^(.*[가-힣]) ?(것이?야|거야|거임|것임|거다|것이다|거예|건데|게|래|예정(?:이야|임|이다)?|계획(?:이야|임|이다)?)$/);
  if (will && jong(will[1][will[1].length - 1]) === 8) return clause(`${will[1]} ${/^(예정|계획)/.exec(will[2])?.[0] ?? "것"}`, "이");
  const like = a.match(/^(.*[가-힣]) ?듯(함|해|하다|싶어|싶음|싶다)?$/); // 느릴듯 → 느릴 것 같다
  if (like && [4, 8].includes(jong(like[1][like[1].length - 1]))) return clause(`${like[1]} 것 `, "같");
  const told = a.match(/^(.*(?:[가-힣](?:으|하|쓰|이|리|지|보|주|추|오|내)|(?:^|\s)(?:하|쓰|내|보)))래$/); // 표 꼭 넣으래 → 넣으라고 했다
  if (told) return clause(`${told[1]}라고 `, "했");
  if (/(한|된|는|좋|많|싫|같)대$/.test(a) || (/대$/.test(a) && jong(a[a.length - 2]) === 20)) return clause(`${a.slice(0, -1)}다고 `, "했"); // 선생님이 잘했대 → 잘했다고 했다
  if (/(마다|바다|소다|사이다|캐나다|수다|판다)$/.test(a)) return { kind: "noun", head: a };
  if (/길래[요\s.!?~ㅋㅎ]*$/.test(answer)) return { kind: "reason", head: a };
  if (/(때문|때문에|(?<!보고|설명|독|순|질|용|부|각|유|문|에)서|려고|려구|니까|느라고?|위해)$/.test(a) && !/에서$/.test(a)) return { kind: "reason", head: a };
  const be = a.match(/^(.*?)(이거든|입니다|인데|이지|이야|이다|이에|이예|예)$/);
  if (be && be[1]) return clause(be[1].replace(/\s?거$/, " 것").trim(), "이");
  if (/[^해어아여돼되]야$/.test(a) && jong(a[a.length - 2]) < 1) return clause(a.slice(0, -1).replace(/\s?거$/, " 것").trim(), "이");
  if (/(한다|합니다)$/.test(a)) return clause(a.replace(/(한다|합니다)$/, ""), "하", true);
  if (/(된다|됩니다)$/.test(a)) return clause(a.replace(/(된다|됩니다)$/, ""), "되", true);
  if (/다$/.test(a) && a.length > 1) {
    const p = a[a.length - 2];
    if (/든다$|(^|\s)[운논분돈건연안민문푼턴]다$/.test(a)) return clause(a.slice(0, -2), String.fromCharCode(p.charCodeAt(0) + 4), true); // 만든다 → 만들
    if (/[가-힣]는다$/.test(a) && jong(a[a.length - 3]) > 0) return clause("", a.slice(0, -2), true);
    if (jong(p) === 4) return clause(a.slice(0, -2), String.fromCharCode(p.charCodeAt(0) - 4), true);
    if (jong(p) >= 0) return clause("", a.slice(0, -1));
  }
  return openStem(a) ?? mStem(a) ?? { kind: "noun", head: a };
}

const put = (ch: string, j: number) => String.fromCharCode(ch.charCodeAt(0) + j);

/** 줄기에 말끝 붙이기: 하 → 한다 / 함 / 합니다 / 하기 */
function conj(stem: string, form: Tone | "gi", verb = false): string {
  if (form === "eum") stem = stem.replace(/하였$/, "했").replace(/되었$/, "됐");
  const last = stem[stem.length - 1];
  const rest = stem.slice(0, -1);
  const has = jong(last) > 0;
  if (form === "gi") return stem + "기";
  if (form === "eum") {
    if (last === "했") return rest + "함";
    if (last === "됐") return rest + "됨";
    if (jong(last) === 8) return rest + put(last, 2); // 만들 → 만듦
    if (jong(last) === 17 && BIEUP_END.test(rest + put(last, -17))) return rest + put(last, -17) + "움"; // 어렵 → 어려움
    return has ? stem + "음" : rest + put(last, 16);
  }
  if (form === "nida") return has && jong(last) !== 8 ? stem + "습니다" : rest + put(last, jong(last) === 8 ? 9 : 17) + "니다";
  if (!verb) return stem + "다";
  if (jong(last) === 8) return rest + put(last, -4) + "다"; // 만들 → 만든다
  return has ? stem + "는다" : rest + put(last, 4) + "다";
}

const end = (p: Extract<Parsed, { kind: "clause" }>, form: Tone | "gi") => p.head + conj(p.stem, form, p.verb);

/** 언제, 무엇을 하다가: "뉴스 보고", "세 번째 잴 때", "수업 시간에" */
export const WHEN =
  /(때에?|동안|중에|면서|으며|[아어여해와워려져봐가]서|[보듣읽하가되먹쓰]고|에서|에게|[가-힣]에|으로|다가|[\s은한난본된]후에?|뒤에?|부터|까지|마다|니까|자마자|더니)$/;

/** 맡은 일. "나는 표, 지은이는 실험"이면 "을 맡았다"가 맞다 */
const ROLE = /(표|실험|발표|정리|측정|기록|조사|자료|피피티|ppt|글|그래프|사진|촬영|편집|설문|대본|계산|분석|준비|디자인|보고서|[가-힣]기)$/i;
const DO = /[서고로] (실험|조사|비교|측정|관찰|분석|정리|탐구|공부|발표|반복|설문)$/;

/** 틀(했다 꼴로 써 둔 것)에 답을 넣고 말끝을 맞춘다 */
function framed(frame: string, word: string, tone: Tone): string {
  if (frame === "{}이/가 맡았다") {
    // "민수 실험 지은 표" → "민수는 실험, 지은은 표"
    const w = word.split(/[,\s]+/);
    if (w.length > 3 && w.length % 2 === 0 && w.every((x, i) => (i % 2 ? ROLE.test(x) : /^[가-힣]{2,3}$/.test(x) && !ROLE.test(x))))
      word = w.map((x, i) => (i % 2 ? x + (i < w.length - 1 ? "," : "") : fillFrame("{}은/는", x))).join(" ");
    if (ROLE.test(word)) frame = "{}을/를 맡았다";
  }
  if (frame === "{}을/를 직접 했다" && /([가-힣]{2}자|장|담당|역할)$/.test(word)) frame = "{}을/를 맡았다"; // 사회자
  if (frame === "{}이/가 잘했다" && ROLE.test(word)) frame = "{}을/를 잘했다"; // 서준이 발표
  if (/알아보았다$/.test(frame) && /(실험|조사|탐구)$/.test(word)) frame = "{}을/를 했다";
  if (/ 것은 /.test(word)) frame = "{}이다"; // 바꾼 것은 농도, 같게 둔 것은 온도
  if (/궁금/.test(frame) && /(적|많|빠르|느리|높|낮|길|짧|늦|크|작|같|다르|비슷하)게$/.test(word)) return `${word} 나올 것 ${conj("같았", tone)}`; // 가설: 3%에서 제일 적게
  if (/수업$/.test(word)) frame = frame.replace("{} 수업에서", "{}에서");
  else if (/시간$/.test(word)) frame = frame.replace("{} 수업에서", "{}에");
  else if (WHEN.test(word)) frame = frame.replace("{} 수업에서 시작되었다", "{} 떠올랐다"); // 먹이그물 배우다가 떠올랐다
  if (/[가-힣]까$/.test(word) && /궁금/.test(frame)) return `${word}?`; // 왜 늦을까 → 왜 늦을까?
  if (/지$/.test(word)) frame = frame.replace("{}이/가 궁금", "{} 궁금"); // 왜 늦는지 궁금했다
  // "상추로 해보기" → "먼저 상추로 해볼 것이다"
  if (/것이다$/.test(frame) && (/ \S*[하보]기$/.test(word) || DO.test(word))) {
    const w = DO.test(word) ? word + "할" : word.slice(0, -2) + put(word[word.length - 2], 8);
    return frame.slice(0, frame.indexOf("{}")) + w + " 것" + conj("이", tone);
  }
  if (/[같하크작]게$/.test(word)) return `${word} ${conj("했", tone)}`; // 나머지는 같게 → 같게 했다
  if (frame.startsWith("{}과/와")) word = word.replace(/(이?랑|하고)$/, "");
  if (/(많이|자세히|오래|다시|또|같이|더|제대로|꼼꼼히)$/.test(word)) frame = frame.replace("{}을/를", "{}").replace("{}부터 할", "{} 해 볼");
  const s = fillFrame(WHEN.test(word) && !/기억에/.test(frame) ? frame.replace(/\{\}(?:[가-힣]+\/[가-힣]+| 때문에|에(?= ))/, "{}") : frame, word);
  const p = parse(s);
  return p.kind === "clause" ? end(p, tone) : s;
}

/** 이름만 말한 답이면 그 이름: "수학 시간이었" → "수학 시간". "값이 15%였"처럼 무엇이 어떻다는 말이면 없다 */
const nameIn = (said: string) => {
  const m = said.match(/^(.{1,30}?)(이었|였|이)$/);
  return m && !/[은는이가도을를] |것$/.test(m[1]) && !/(보|붙|쓰|먹|끓|높|줄|녹|모|기|비|직|꼬|섞|놓|쌓)$/.test(m[1]) ? m[1] : null;
};

/** 답 → 글에 넣을 문장. frame 은 답이 낱말뿐일 때 쓰는 틀 */
export function toSentence(answer: string, tone: Tone, frame = "{}이다"): string {
  // 말끝을 바꾸기 전에 격식체로: 그래야 "-습니다", "-음" 으로 바꿔도 "쟀" 같은 말이 남지 않는다
  const parts = formal(answer).split(/(?<=[^\d\s])[.!]+\s+|\n+|(?<=\?)\s+/).filter((s) => clean(s));
  return parts
    .map((s, i) => {
      if (/\?\s*$/.test(s)) return s.trim();
      const p = parse(s);
      const name = p.kind === "clause" && parts.length === 1 && frame !== "{}이다" && nameIn(p.head + p.stem);
      if (name) return framed(frame, name, tone) + "."; // 수학 시간이었어 → 수학 시간
      if (p.kind === "clause") return end(p, tone) + ".";
      if (p.kind === "reason") {
        const h = p.head;
        if (/\?\s*$/.test(parts[i - 1] ?? "") && !/때문에?$/.test(h)) return `${h} 그렇게 ${conj("했", tone)}.`; // 왜 3번만 쟀나요? 하루뿐이라서
        if (/것이다$/.test(frame) && /서$/.test(h)) return framed(frame.replace(/\{\}[가-힣/]+/, "{}"), h, tone) + "."; // 온도 바꿔서 → 온도 바꿔서 해 볼 것이다
        if (/때문에?$/.test(h)) return h.replace(/에$/, "") + conj("이", tone) + ".";
        // "봐서" + "{} 때문에 궁금해졌다" → 봐서 궁금해졌다
        const did = parts.length === 1 && frame.match(/^\{\} 때문에 (.+)$/)?.[1];
        if (did) return framed(`{} ${did}`, h, tone) + ".";
        if (/려[고구]$/.test(h)) return `${h.replace(/구$/, "고")} ${/것이다$/.test(frame) ? conj("하", tone, true) : conj("했", tone)}.`;
        const is = !/[달몰빨골올잘놀말날갈]라서$|(^|\s)자라서$/.test(h) && h.match(/^(.*?)이?라서$/); // 꿈이 개발자라서 → 꿈이 개발자이다
        if (is) return is[1] + conj("이", tone) + ".";
        // 햇빛이 달라서 → 햇빛이 달랐다
        if (/서$/.test(h) && jong(h[h.length - 2]) === 0) return h.slice(0, -2) + conj(put(h[h.length - 2], 20), tone) + ".";
        return `${h} 그렇게 ${conj("했", tone)}.`;
      }
      const s2 = framed(parts.length > 1 ? "{}이다" : frame, p.head, tone);
      return /\?$/.test(s2) ? s2 : s2 + ".";
    })
    .map(formal)
    .join(" ");
}

/** 답 → 까닭 문장: "꽂기 쉬웠어" → "꽂기 쉬웠기 때문이다." */
export function toReason(answer: string, tone: Tone): string {
  answer = formal(answer);
  const p = parse(answer);
  if (p.kind === "clause") return `${end(p, "gi")} 때문${conj("이", tone)}.`;
  if (p.kind === "noun") return `${p.head} 때문${conj("이", tone)}.`;
  if (/때문에?$/.test(p.head)) return toSentence(answer, tone);
  return `${p.head.replace(/려구$/, "려고")} 그렇게 ${conj("했", tone)}.`;
}

/** 답 → 이름씨 덩어리: "식물마다 달랐어" → "식물마다 달랐다는 것" */
export function toNoun(answer: string): string {
  const p = parse(answer);
  if (p.kind !== "clause") return p.head.replace(/\s?거$/, " 것");
  if (p.stem === "이") return / 것$/.test(p.head) ? p.head : `${p.head}이라는 것`;
  return `${end(p, "da")}는 것`;
}

/** 동작을 되풀이한 답에서 수와 양만: "세번 쟀어" → "세 번", "90%에서 40%로 떨어졌어" → "90%에서 40%로" */
export function amountOf(answer: string): string | null {
  const m =
    clean(answer).match(
      /^(.*(?:번|회|명|개|분|시간|일|주|달|초|차례|씩|동안|정도|도|℃|%|[a-zA-Z]|에게|부터|까지))\s?(?:측정|관찰|반복|실험|조사|기록|사용|진행)?(?:했|쟀|봤|돌렸|걸렸|물어봤|썼|넣었|키웠|이었|였)[가-힣]*$/,
    ) ?? clean(answer).match(/^(.*\d\S*로)\s?(?:떨어|줄|늘|커|작아|올|내려|바뀌|변|증가|감소|됐|되|빨라|느려|높아|낮아|많아|길어|짧아|달라)[가-힣]*$/);
  return m && m[1].length <= 30 && !/는데|지만|아서|어서/.test(m[1]) ? m[1] : null;
}

const bareAnswer = (a: string) => a.trim().replace(/[\s.!?~;ㅋㅎㅠㅜ]+$/, "");

/** 모른다는 답 */
export const isUnsure = (answer: string) =>
  /^(잘 ?)?(모름|몰라[가-힣]*|몰랑|모르겠[가-힣]*|기억[이은도]? ?(잘 ?)?안 ?[가-힣]*|생각[이은도]? ?(잘 ?)?안 ?[가-힣]*|까먹[가-힣]*|글쎄[가-힣]*|그냥|걍)$/.test(bareAnswer(answer));

/** "진짜야?"에 그렇다는 답 */
export const isYes = (answer: string) =>
  /^(응+|ㅇ+|어+|네+|넵|넹|예|웅|그래|맞[아음다는네습][가-힣]*|ㅁㅈ|ㅇㅋ|오케이|진짜[야임]?|사실[이야임]*|[했봤썼갔][어음다습][가-힣]*|yes|ok)$/i.test(bareAnswer(answer).replace(/\s/g, ""));

/** 안 했거나 없거나 모른다는 답 */
export const isNo = (answer: string) =>
  isUnsure(answer) || /^((딱히|별로|아직|전혀|아니[,.]?) ?)*(아니|아님|아니[야요]|아닌데[요]?|ㄴㄴ|노|no|틀[려렸림린][가-힣]*|뻥[가-힣]*|없음|없[어는][가-힣]*|아직|안 ?(했|쟀|봤|썼|정했|셌|재 ?봤|해 ?봤)[가-힣]*|((그런|한|별|딱히) ?)?(적|거|것|일|데|계획|생각|예정|마음) ?없[가-힣]*|안 ?함)$/i.test(bareAnswer(answer));

/**
 * 말만 격식체로: 무엇으로 했는지 같은 낱말은 그대로 두고 동사만 바꾼다.
 * 자로 쟀다 → 자로 측정하였다, 현미경으로 봤다 → 현미경으로 관찰하였다, 표에 적음 → 표에 기록함, 했다 → 하였다
 */
const FORMAL: [RegExp, string][] = [
  [/(^|\s)(?:쟀|재었)(다|음|고|는데|으며)/g, "$1측정하였$2"],
  [/(^|\s)잼(?=[.,\s]|$)/g, "$1측정함"],
  [/(^|\s)(?:알아|찾아)봤(다|음|고|는데)/g, "$1조사하였$2"],
  [/(^|\s)(?:알아|찾아)봄(?=[.,\s]|$)/g, "$1조사함"],
  [/([을를]|로|으로) 봤(다|음|고|는데)/g, "$1 관찰하였$2"],
  [/([을를]|로|으로) 봄(?=[.,\s]|$)/g, "$1 관찰함"],
  [/([에을를]) 적었(다|음|고|는데)/g, "$1 기록하였$2"],
  [/([에을를]) 적음(?=[.,\s]|$)/g, "$1 기록함"],
  [/했(다|음|고|으며)(?=[.,\s]|$)/g, "하였$1"],
];
export function formal(s: string): string {
  return FORMAL.reduce((t, [re, to]) => t.replace(re, to), s);
}

/*
 * 채팅에서 할 일 뽑기 (AI 없이 규칙으로). 할 일 추가 칸 대신 쓴다.
 *   "내가 결론 쓸게"             → 결론 쓰기 (나)
 *   "하늘아 자료 좀 찾아 줘"      → 자료 찾기 (하늘)
 *   "금요일까지 PPT 만들어야 돼"  → PPT 만들기 (마감 금요일)
 *   "결론 다 썼어"               → 끝낸 일 찾기 (doneIn)
 * import 가 없어서 node 로 바로 시험할 수 있다.
 */

export type Who = { id: number; name: string };
export type Ask = { title: string; who: number | null; due: string | null };

const H = (c: string) => c.charCodeAt(0) - 0xac00; // 한글 한 글자 번호
const isH = (c: string) => H(c) >= 0 && H(c) < 11172;
const jong = (c: string) => (isH(c) ? H(c) % 28 : -1); // 받침 (8 = ㄹ)
const vowel = (c: string) => (isH(c) ? Math.floor((H(c) % 588) / 28) : -1);
const withVowel = (c: string, v: number) => String.fromCharCode(0xac00 + Math.floor(H(c) / 588) * 588 + v * 28);

/** 빼는 말: 나·너·우리, 맞장구, 꾸미는 말 */
const FILL = new Set(
  ("내가 제가 나 저 난 전 나는 저는 내 제 나도 저도 우리 우리가 우리는 너 너가 니가 네가 너는 니 " +
    "그럼 그러면 그러니까 그냥 일단 먼저 아 어 음 오케이 ㅇㅋ ok 좋아 좋아요 네 넵 넹 응 웅 ㅇㅇ " +
    "좀 꼭 빨리 얼른 한번 다들 모두 혹시 제발 진짜 그 이 저기 그리고 근데 아니면 나중에 이따 이따가 있다가 잠깐 금방 곧 더 잘 " +
    "고마워 고마워요 감사 감사해 감사합니다 땡큐 미안 미안해 알겠어 알았어 그래 콜 ㄱㄱ 고고 와 헐 대박 아하 " +
    "그건 이건 그거 이거 저거 그것 이것 그걸 이걸 거 것 다 전부")
    .split(" "),
);
/** 할 일이 아닌 말 ("집에 갈게", "밥 먹자", "나중에 연락할게") */
const NOT_TASK = /^(밥|점심|저녁|아침|집|학원|화장실|잠|연락|전화|톡|카톡|답장|산책|운동|게임|여기|거기|그렇게|이렇게|저렇게|같이)|^(\S+ )?(가기|오기)$|말하기$/;

/** "써" "찾아" "만들어" "올려" 처럼 '-어' 꼴 → 그 동사의 줄기 ("쓰" "찾" "만들" "올리"). 하다는 "하" */
function stemOfA(w: string): string | null {
  if (!w) return null;
  if (w.endsWith("도와")) return w.slice(0, -2) + "돕";
  const s = w.slice(-1);
  const rest = w.slice(0, -1);
  if (s === "해") return rest + "하";
  if (s === "아" || s === "어") return rest && jong(rest.slice(-1)) > 0 ? rest : null;
  if (s === "써") return rest + "쓰";
  if (s === "꺼") return rest + "끄";
  if (jong(s) !== 0) return null;
  const v = vowel(s);
  if (v === 6) return rest + withVowel(s, 20); // 려 → 리, 겨 → 기, 여 → 이
  if (v === 14) return rest + withVowel(s, 13); // 꿔 → 꾸, 워 → 우
  if (v === 9) return rest + withVowel(s, 8); // 와 → 오, 봐 → 보
  if (v === 1 || v === 0) return w; // 내, 보내, 가, 사
  return null;
}

/** "ㄹ게" 꼴의 앞부분 → 줄기: "쓸" → "쓰", "올릴" → "올리", "할" → "하". 만들처럼 원래 ㄹ 인 동사는 그대로 */
function stemOfL(w: string): string | null {
  if (w.endsWith("을")) return w.length > 1 ? w.slice(0, -1) : null;
  if (/(만들|풀|열|걸|밀|팔)$/.test(w)) return w;
  const s = w.slice(-1);
  if (jong(s) !== 8) return null;
  return w.slice(0, -1) + String.fromCharCode(s.charCodeAt(0) - 8);
}

/** 줄기 → 할 일 이름 끝: "쓰" → "쓰기". "정리하" → "정리" (하다는 앞말만), "정하" → "정하기" */
function nounOf(stem: string): string {
  if (stem === "하") return "";
  if (stem.endsWith("하") && stem.length >= 3) return stem.slice(0, -1);
  return stem + "기";
}

/* ---------- 날짜 ---------- */

const DAY = "일월화수목금토";
const iso = (d: Date) => d.toISOString().slice(0, 10);
function plus(today: string, n: number) {
  const d = new Date(today + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return iso(d);
}
const real = (y: number, m: number, d: number) => {
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? iso(t) : null;
};

/** 문장에서 마감 날짜를 찾는다. 찾은 말은 빼고 돌려준다 */
export function dueIn(s: string, today: string): { due: string | null; rest: string } {
  const now = new Date(today + "T00:00:00Z");
  const y = now.getUTCFullYear();
  const dow = now.getUTCDay();
  const tail = "\\s?(?:까지|전까지|전에|안에|내로|중으로|에)?";
  // 몇 월 며칠: 두 달 넘게 지난 날이면 내년
  const md = (mo: number, d: number) => {
    const x = mo >= 1 && mo <= 12 ? real(y, mo, d) : null;
    return x && x < plus(today, -60) ? real(y + 1, mo, d) : x;
  };
  const rules: [RegExp, (m: RegExpMatchArray) => string | null][] = [
    [/(\d{1,2})\s?월\s?(\d{1,2})\s?일/, (m) => md(+m[1], +m[2])],
    [/(?<![\d.])(\d{1,2})[/.](\d{1,2})(?=\s|$|까지|전|에|일)/, (m) => md(+m[1], +m[2])],
    [/(\d{1,2})\s?일\s?(?=까지|전|에|$)/, (m) => {
      const mo = now.getUTCMonth() + 1;
      return +m[1] >= now.getUTCDate() ? real(y, mo, +m[1]) : mo === 12 ? real(y + 1, 1, +m[1]) : real(y, mo + 1, +m[1]);
    }],
    [/(\d{1,2})\s?일\s?(?:뒤|후)/, (m) => plus(today, +m[1])],
    [/(?:일주일|한\s?주)\s?(?:뒤|후)/, () => plus(today, 7)],
    [/(?:내일\s?모레|낼\s?모레|모레)/, () => plus(today, 2)],
    [/(?:내일|낼)/, () => plus(today, 1)],
    [/오늘/, () => today],
    [/글피/, () => plus(today, 3)],
    [/(이번\s?주|다음\s?주|담주|다다음\s?주)?\s?([월화수목금토일])\s?(?:요일|욜)/, (m) => {
      const t = DAY.indexOf(m[2]);
      const mon = (dow + 6) % 7; // 월요일부터 센 오늘
      const at = (t + 6) % 7;
      const week = !m[1] ? null : /다다음/.test(m[1]) ? 14 : /이번/.test(m[1]) ? 0 : 7;
      if (week === null || (week === 0 && at < mon)) return plus(today, (t - dow + 7) % 7 || 7);
      return plus(today, week - mon + at);
    }],
    [/주말/, () => plus(today, (7 - dow) % 7)],
  ];
  for (const [re, f] of rules) {
    const m = s.match(new RegExp(re.source + tail));
    if (!m) continue;
    const due = f(m);
    if (due) return { due, rest: (s.slice(0, m.index) + " " + s.slice(m.index! + m[0].length)).trim() };
  }
  return { due: null, rest: s };
}

/* ---------- 누가 ---------- */

/** 이름을 부른 말: "@정하늘", "정하늘", "하늘아", "하늘이가", "하늘한테" */
function named(s: string, crew: Who[]): { id: number; at: RegExp } | null {
  for (const m of crew) {
    const given = m.name.length === 3 ? m.name.slice(1) : m.name.length === 4 ? m.name.slice(2) : null;
    const names = [m.name, given].filter(Boolean).map((n) => n!.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    const at = new RegExp(`(?:^|\\s)@?(?:${names.join("|")})(?:아|야|이가|이는|이도|이랑|이한테|이|가|는|도|랑|한테|님|씨)?(?=,|\\s|$)`, "g");
    if (s.match(at)) return { id: m.id, at };
  }
  return null;
}

/* ---------- 할 일 뽑기 ---------- */

/** 말끝 꼴: 약속(내가 한다), 부탁(남이 한다), 해야 한다, 하기로 했다, 하자 */
const ENDS: { re: RegExp; kind: "me" | "you" | "must" | "plan" | "let"; stem: (w: string) => string | null }[] = [
  { re: /(\S*?)\s?(?:줘|줘요|줘용|주라|줄래|줄래요|주세요|주실래요|주면\s?돼|주면\s?좋겠어|줄\s?수\s?있어)$/, kind: "you", stem: stemOfA },
  { re: /(\S*?)\s?부탁(?:해|해요|해용|함|합니다|드려요)$/, kind: "you", stem: (w) => w + "하" },
  { re: /(\S+?)기로\s?(?:했어|했어요|함|했음|했다|해|하자|정했어|정함)$/, kind: "plan", stem: (w) => w },
  { re: /(\S+?)야(?:지|겠다|겠어|겠네)?\s?(?:돼|됨|되|돼요|된다|됩니다|해|함|한다|해요|합니다)$/, kind: "must", stem: stemOfA },
  { re: /(\S+?)야(?:지|겠다|겠어)$/, kind: "must", stem: stemOfA },
  { re: /(\S+?)[게께](?:요|용|여)?$/, kind: "me", stem: (w) => (w.endsWith("하") ? w : stemOfL(w)) },
  { re: /(\S+?)겠(?:습니다|어요?|음)$/, kind: "me", stem: (w) => w },
  { re: /(\S*?)\s?합시다$/, kind: "let", stem: (w) => w + "하" },
  { re: /(\S+?)자$/, kind: "let", stem: (w) => w },
];

/** 한 문장 → 할 일 하나 (없으면 null) */
/** 지난 일을 말하는 끝말인가: 끝 글자 바로 앞 글자에 받침 ㅆ ("올렸어", "했어", "봤음") */
function past(word: string): boolean {
  const c = word.length >= 2 ? word.charCodeAt(word.length - 2) - 0xac00 : -1;
  return c >= 0 && c < 11172 && c % 28 === 20;
}

function one(sentence: string, me: number, crew: Who[], today: string): Ask | null {
  let s = sentence
    .replace(/[ㅋㅎㅠㅜ^~!.]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!s || s.length > 80 || /[?？]$/.test(sentence.trim())) return null;
  const { due, rest } = dueIn(s, today);
  s = rest;
  // 부른 이름은 먼저 뺀다 ("그래프 그려 줘 서진아"). 할 사람은 나 말고 다른 친구 가운데서
  const others = crew.filter((c) => c.id !== me);
  const call = named(s, others);
  for (const c of [call, named(s, crew.filter((c) => c.id === me))]) if (c) s = s.replace(c.at, " ").replace(/^[\s,]+|[\s,]+$/g, "").replace(/\s+/g, " ");
  let end = ENDS.map((e) => ({ e, m: s.match(e.re) })).find((x) => x.m);
  // "서진아 결론 써": 이름을 불렀으면 '-어'로 끝나도 부탁이다
  // 단 "@이서연 자료 다 올렸어"처럼 이미 한 일(-었어, -했어)을 알리는 말은 부탁이 아니다
  if (!end && call && /\S \S+$/.test(s) && !past(s.match(/(\S+)$/)![1]) && !DONE.test(s)) end = { e: ENDS[0], m: s.match(/(\S+)$/) };
  if (!end) return null;
  const { e, m } = end;
  if (e.kind === "let" && !due) return null; // "밥 먹자" 같은 말이 많아서 날짜가 있을 때만
  let front = s.slice(0, m!.index).trim();
  let verb = m![1];
  if (!verb && e.kind === "you") {
    // "찾아 줘": 동사가 앞 낱말
    const ws = front.split(" ");
    verb = ws.pop() ?? "";
    front = ws.join(" ");
  }
  if (/^(안|못)/.test(verb) || /(?:^|\s)(안|못)$/.test(front)) return null; // "안 할게", "못 해"
  const stem = verb ? e.stem(verb) : "하";
  if (stem === null) return null;
  // 누가: 약속은 말한 사람, 나머지는 부른 사람 → '내가' → (둘뿐이면) 다른 친구
  let who: number | null = null;
  if (e.kind === "me") who = me;
  else if (call) who = call.id;
  else if (/(?:^|\s)(내가|제가|난|나|저|나는|저는)(?:\s|$)/.test(s)) who = me;
  else if (e.kind === "you" && others.length === 1) who = others[0].id;
  // 무엇을: 앞말에서 나·좀·그거 같은 말과 '을/를/은/는'을 빼고, 동사는 '-기'로
  const words = front
    .split(" ")
    .filter((w) => w && !FILL.has(w))
    .map((w) => w.replace(/(?<=..)(을|은|는|도)$|(?<=.)를$/, ""))
    .filter((w) => w && !FILL.has(w));
  const front_n = words.length;
  const noun = nounOf(stem); // "" (하다), "정리" (정리하다), "쓰기"
  if (noun) words.push(noun);
  const title = words.join(" ").replace(/\s(담당|맡기)$/, "").trim();
  const what = front_n > 0 || (noun !== "" && !noun.endsWith("기")); // 무엇을 하는지가 있어야 ("내가 할게"는 빼고)
  if (!what || title.length < 2 || title.length > 40 || NOT_TASK.test(title) || !/[가-힣a-zA-Z]/.test(title)) return null;
  return { title, who, due };
}

/** 채팅 한 번 → 할 일들 (많아야 3개) */
export function tasksIn(body: string, me: number, crew: Who[], today: string): Ask[] {
  const out: Ask[] = [];
  for (const sent of body.match(/[^.!?\n]+[.!?]*/g) ?? []) {
    const t = one(sent, me, crew, today);
    if (t && !out.some((o) => o.title === t.title)) out.push(t);
  }
  return out.slice(0, 3);
}

/* ---------- 끝낸 일 ---------- */

const DONE = /(?:다\s?|전부\s?)?(?:했|썼|만들었|찾았|올렸|끝냈|끝났|넣었|놨|뒀|봤|찍었|냈|마쳤|정했|그렸|고쳤|바꿨|보냈|읽었)(?:어|어요|다|음|습니다|어용|엉|당)?$|(?:완료|끝|완성|마무리)(?:했어요?|함|임|됨)?$/;

/** 끝냈다는 말이면 그 문장(무엇을 끝냈는지 맞춰 볼 말). 아니면 null. strong: "다", "끝", "완료" 가 있어서 확실한가 */
export function doneIn(body: string): { text: string; strong: boolean } | null {
  for (const sent of body.match(/[^.!?\n]+[.!?]*/g) ?? []) {
    const s = sent.replace(/[ㅋㅎㅠㅜ^~!.]+$/g, "").trim();
    if (!s || /[?？]$/.test(sent.trim()) || /(?:^|\s)(안|못)\s?\S+$/.test(s)) continue;
    if (DONE.test(s)) return { text: s, strong: /(?:^|\s)(다|전부)\s?\S+$|완료|끝|완성|마무리/.test(s) };
  }
  return null;
}

/** 할 일 이름의 낱말 가운데 채팅에 나온 것 수 ("결론 쓰기" ↔ "결론 다 썼어" → 1) */
export function overlap(title: string, text: string): number {
  return title
    .split(" ")
    .map((w) => w.replace(/기$/, ""))
    .filter((w) => w.length >= 2 && text.includes(w)).length;
}

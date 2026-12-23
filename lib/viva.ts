import { chartData, plot, unitOf } from "./blocks";
import { sentencesOf } from "./brief";
import { roleOf } from "./deck";
import { fillFrame, fitJosa } from "./josa";
import { nounsOf } from "./nouns";
import type { Paper } from "./paper";
import { digits, numbersIn } from "./spoken";
import { bare, factsOf } from "./tableSay";

/*
 * 질문 연습. 선생님이 물어볼 만한 것을 글에서 찾아 묻는다. AI 없이, 글에 적힌 숫자, 낱말, 까닭에서 질문을 만든다.
 * 점수는 매기지 않는다. 글에 적은 것 가운데 무엇을 말했고 무엇을 빠뜨렸는지만 알려 준다.
 */

/** 답에 들어가면 좋은 말. any 가운데 하나라도 말하면 된다 */
export type Key = { show: string; any: string[] };
export type Ask = {
  id: string; // 연습 기록과 잇는 이름
  q: string;
  why: string; // 왜 묻는지, 무엇을 말하면 되는지
  from: string; // 글의 어느 칸
  quote: string[]; // 글에 적힌 답
  keys: Key[];
};

type Part = { name: string; role: ReturnType<typeof roleOf>; says: string[] };

const RECORD = ["setuk", "autonomy", "club", "career", "behavior", "selfeval"];
const EXPERIMENT = /실험|측정|재배|관찰|반복|비커|전극|온도|농도/;
const cut = (s: string, n = 46) => (s.length > n ? s.slice(0, n).replace(/\s\S*$/, "") + "…" : s.replace(/[.]$/, ""));

/* ---------- 어려운 말 찾기 ---------- */

const NAMED = /([가-힣]{2,14})\(([A-Za-z][A-Za-z\s-]{2,40})\)/g; // 젠트리피케이션(gentrification)
const TAIL = /(?<![가-힣])([가-힣A-Za-z]{2,8} ?(?:현상|효과|법칙|원리|이론|반응|모형|계수|지수|분포|편향|오류|역설|작용))(?=[^가-힣]|[은는이가을를의에과와도로]|으로|이라|이다|때문)/g;
const VAGUE = /^(이런|그런|어떤|좋은|같은|다른|이러한|그러한|실제|모든|여러|가장|또한|그리고|이|그|저|큰|작은|주된|주요|화학|자연|사회|실험|연구|과학|학생들?|친구들?|사람들?|긍정적|부정적|\S*[은는한된할될인의을를에로]) ?\S+$/;
const HARD =
  /산화[ ·-]?환원|유의미|상관관계|인과관계|표준편차|대조군|촉매|효소|삼투압?|증산|광합성|산화|환원|전해질|활성화 에너지|평형 상태|엔트로피|관성|가속도|마찰력|전압|전류|저항|주파수|파장|굴절|알고리즘|표본|모집단|신뢰도|타당도|귀납|연역|기회비용|탄력성|외부 ?효과|비교 ?우위|생물 다양성|지속 ?가능성|탄소 ?중립|미세 ?플라스틱|온실 ?효과|부영양화|딥러닝|머신러닝|인공 ?신경망|빅데이터|항상성|호르몬|항체|돌연변이|유전자|미분|적분|확률 분포|정규 ?분포|회귀/g;

/** 뜻을 물어볼 만한 말 */
export function termsOf(text: string): string[] {
  const got = new Map<string, number>();
  const add = (w: string, n: number) => {
    const t = w.trim();
    if (t.length > 1 && !VAGUE.test(t)) got.set(t, (got.get(t) ?? 0) + n);
  };
  for (const m of text.matchAll(NAMED)) add(m[1], 5);
  for (const m of text.matchAll(TAIL)) add(m[1], 2);
  for (const m of text.matchAll(HARD)) add(m[0], 1);
  const out: string[] = [];
  // "삼투"와 "삼투 현상", "산화 환원"과 "환원 반응"은 하나만
  for (const [w] of [...got].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)) if (!out.some((x) => x.includes(w) || w.split(" ").some((p) => p.length > 1 && x.includes(p)))) out.push(w);
  return out;
}

/* ---------- 말했으면 좋은 것 ---------- */

const say = (show: string, ...any: string[]): Key => ({ show, any });
/** 문장에서 숫자와 중요한 말을 고른다. 글 전체에 자주 나오고 제목에도 있는 말이 먼저다 */
function keysOf(quote: string[], nouns: Map<string, number>, title: string, max = 4): Key[] {
  const text = quote.join("\n");
  const nums = [...new Set(numbersIn(text).filter((n) => n.unit).map((n) => n.text))].slice(0, 1);
  const terms = termsOf(text).slice(0, 2);
  const words = [...nouns.keys()]
    .filter((w) => new RegExp(`(?<![가-힣])${w}`).test(text) && !terms.some((t) => t.includes(w)))
    .sort((a, b) => (nouns.get(b)! + (title.includes(b) ? 3 : 0)) - (nouns.get(a)! + (title.includes(a) ? 3 : 0)));
  return [...nums, ...terms, ...words.filter((w) => !words.some((x) => x !== w && x.includes(w)))].slice(0, max).map((w) => say(w, w));
}
const DOWN = say("줄었다는 것", "낮아", "낮았", "줄", "떨어", "감소", "내려", "작아");
const UP = say("늘었다는 것", "높아", "높았", "늘", "증가", "올라", "커", "많아");

/* ---------- 질문 만들기 ---------- */

export function asksOf(paper: Paper, o: { kind: string; team: boolean }): Ask[] {
  const out: Ask[] = [];
  const used = new Set<string>();
  const parts: Part[] = paper.sections.map((s) => {
    const name = s.title.replace(/^\d+\.\s*/, "").replace(/^\d{1,2}장\s*[:.]?\s*/, "");
    return { name, role: name ? roleOf(name) : "other", says: s.blocks.flatMap((b) => (b.t === "p" || b.t === "li" ? sentencesOf(b.text) : [])) };
  });
  const body = parts.filter((p) => p.role !== "refs" && p.role !== "ai" && p.role !== "qna");
  const whole = body.flatMap((p) => p.says).join("\n");
  if (whole.replace(/\s/g, "").length < 60) return []; // 물어볼 것이 아직 없다
  const nouns = nounsOf(paper.title + "\n" + whole);
  const pick = (says: string[], max?: number) => keysOf(says, nouns, paper.title, max);
  const from = (...roles: Part["role"][]) => {
    const p = roles.flatMap((r) => body.filter((x) => x.role === r && x.says.length));
    return { name: p[0]?.name ?? "", says: p.flatMap((x) => x.says) };
  };
  const add = (id: string, q: string, why: string, at: { name: string; says: string[] }, keys?: Key[]) => {
    if (used.has(id)) return;
    used.add(id);
    out.push({ id, q, why, from: at.name, quote: at.says, keys: keys ?? pick(at.says) });
  };
  const some = (p: { name: string; says: string[] }, n: number) => ({ ...p, says: p.says.slice(0, n) });
  const find = (re: RegExp, among: Part[] = body) => {
    for (const p of among) {
      const says = p.says.filter((s) => re.test(s));
      if (says.length) return { name: p.name, says };
    }
    return null;
  };
  const none = { name: "", says: [] as string[] };
  body.sort((a, b) => Number(/과목|단원|교과/.test(a.name)) - Number(/과목|단원|교과/.test(b.name))); // 왜 골랐는지는 과목보다 겪은 일이 먼저

  const [why, ask, how, found, mean, end, limit] = [from("why"), from("ask"), from("how"), from("found"), from("mean"), from("end"), from("limit")];
  const record = RECORD.includes(o.kind);
  const book = o.kind === "reading";

  // 한마디로
  const steps = body.filter((p) => p.role === "how").sort((a, b) => Number(/방법|과정|알아봤/.test(b.name)) - Number(/방법|과정|알아봤/.test(a.name)));
  const gist = record || book ? [body[0]?.says[0], end.says[0]] : [(ask.says.length ? ask : why).says[0], steps[0]?.says[0], (end.says.length ? end : found).says[0]];
  add("한마디", record ? "이 활동이 무엇이었는지 30초 안에 말해 보세요." : book ? "이 책이 어떤 책인지 30초 안에 말해 보세요." : "이 탐구를 처음 듣는 사람에게 30초 안에 설명해 보세요.", record ? "무엇을 했고, 무엇을 알았는지 한 문장씩이면 돼요." : book ? "무엇을 다룬 책이고, 지은이가 하고 싶은 말이 무엇인지 한 문장씩이면 돼요." : "무엇이 궁금했고, 어떻게 알아봤고, 무엇을 알았는지 한 문장씩이면 돼요.", { name: "글 전체", says: gist.filter((s): s is string => !!s) });

  if (record) {
    const role = find(/./, body.filter((p) => /역할/.test(p.name))) ?? find(/맡|담당/) ?? some(how, 2);
    add("맡은 일", "본인이 맡은 일은 뭐였어요? 왜 그 일을 맡았어요?", "여럿이 한 활동이면 꼭 물어요. 내가 한 것만 또렷하게 말하면 돼요.", role);
    const scenes = body.filter((p) => p.role !== "end" && p.role !== "limit").flatMap((p) => p.says.map((s) => ({ p, s }))).filter(({ s }) => s.length > 14 && /[함임음됨했다]\.?$/.test(s) && !/맡|담당/.test(s));
    scenes.sort((a, b) => Number(/\d/.test(b.s)) - Number(/\d/.test(a.s)) || b.s.length - a.s.length);
    for (const { p, s } of scenes.slice(0, 3)) add(`장면:${s.slice(0, 16)}`, `“${cut(s)}”${fitJosa(cut(s).replace("…", ""), "이라고")} 적혀 있네요. 그때 이야기를 자세히 들려주세요.`, "언제, 누구와, 무엇을, 어떻게 했는지 차례로 말하면 돼요.", { name: p.name, says: [s] });
    add("어려웠던 때", "하면서 가장 어려웠던 때는 언제였어요? 어떻게 풀었어요?", "글에 없어도 자주 물어요. 실제로 있었던 일 하나만 떠올려 두세요.", find(/어려|힘들|막혔|실패|갈등|문제/) ?? none);
    add("달라진 점", "이 활동을 하고 나서 달라진 점이 있어요?", "전에는 어떻게 생각했는지부터 말하면 달라진 것이 잘 보여요.", some(end, 3));
    add("이어짐", "앞으로 공부하고 싶은 것과 이 활동은 어떻게 이어져요?", "억지로 잇지 않아도 돼요. 더 알고 싶어진 것 하나면 충분해요.", find(/진로|전공|학과|더 알고|앞으로|싶/) ?? none);
  } else if (book) {
    add("고른 까닭", "왜 이 책을 골랐어요?", "수업, 궁금했던 일, 추천한 사람 가운데 무엇이 먼저였는지 말하면 돼요.", some(why, 3));
    const like = body.find((p) => /인상/.test(p.name));
    add("기억에 남는 부분", "가장 기억에 남는 부분은 어디예요? 왜요?", "정말 읽었는지 보려고 물어요. 장면과 내 느낌을 하나씩 말하세요.", like ? { name: like.name, says: like.says.slice(0, 3) } : none);
    const more = body.find((p) => /찾아본|추가 탐구/.test(p.name) && p.says.length);
    if (more) add("더 찾아본 것", "책 말고 더 찾아본 것은 뭐예요? 책의 내용과 어떻게 달랐어요?", "어디에서 찾았는지부터 말하세요.", { name: more.name, says: more.says.slice(0, 3) });
    add("지은이 생각", "지은이의 생각에 다 동의해요? 다르게 생각하는 부분은 없어요?", "동의하지 않는 데가 있으면 더 좋아요. 까닭만 있으면 돼요.", find(/동의|반대|다르게|비판|의문|하지만/) ?? none);
    add("달라진 점", "이 책을 읽기 전과 뒤에 생각이 어떻게 달라졌어요?", "전에는 어떻게 생각했는지부터 말하면 돼요.", some(end, 3));
  } else {
    add("고른 까닭", "왜 이 주제를 골랐어요?", why.says.length ? "거의 꼭 물어요. 수업에서 들은 것, 겪은 일처럼 실제 있었던 일로 답하세요." : "글에 까닭이 없어서 꼭 물어요. 실제로 있었던 일 하나를 떠올려 두세요.", some(why, 3));
  }

  /* 방법: 숫자마다 까닭을 묻는다 */
  if (!record && !book) {
    steps.push(...body.filter((p) => p.role === "found"));
    const lab = EXPERIMENT.test(how.says.join(" "));
    const again = find(/(\d+|한|두|세|네|다섯|여섯|열)\s?(번|회|차례)씩?\s?(을|를|에 걸쳐|이나)?\s?(더 )?(반복|되풀이|거듭|측정|실험|재|잰|잼|쟀|했|함|시행)/, steps);
    const n = again?.says[0].match(/(\d+|한|두|세|네|다섯|여섯|열)\s?(번|회|차례)/)?.[0];
    const luck = [say("우연이나 실수", "우연", "실수", "오차", "잘못"), say("평균", "평균"), say("믿을 수 있는 결과", "믿", "정확", "신뢰")];
    if (again && n && !/^한/.test(n) && !/^1\D/.test(n)) add("되풀이", `왜 ${n} 되풀이했어요? 한 번만 하면 안 되나요?`, "한 번만 했다면 무엇을 믿기 어려웠을지 말하면 돼요.", some(again, 1), luck);
    else if (lab) add("되풀이", "몇 번 되풀이했어요? 한 번 한 결과를 믿어도 될까요?", "글에 몇 번 했는지가 없어서 물어요. 한 번뿐이었다면 솔직하게 말하고 까닭을 덧붙이세요.", none, luck);

    const people = find(/\d+\s?명/, [...steps, ...body]);
    const survey = people && /설문|조사|물어|응답|인터뷰/.test(whole);
    if (survey) add("표본", `${people.says[0].match(/\d+\s?명/)![0]}의 답을 모든 학생의 생각이라고 해도 될까요?`, "누구에게 물었는지, 그래서 어디까지 말할 수 있는지를 말하면 돼요.", some(people, 2), [say("누구에게 물었는지", "학년", "반", "학교", "친구", "학생"), say("어디까지 말할 수 있는지", "전체", "모든", "일부", "한계", "우리 학교", "다른 학교")]);
    const each = find(/\d+\s?(개|마리|그루|장|g|mL|ml|cm)씩/, steps);
    if (each && !survey) add("몇 개씩", `왜 ${each.says[0].match(/\d+\s?(개|마리|그루|장|g|mL|ml|cm)씩/)![0]} 했어요? 더 적거나 많았으면 어땠을까요?`, "그 숫자로 정한 까닭이면 돼요. 재료나 시간 때문이었다면 그렇게 말해도 괜찮아요.", some(each, 1), [say("그렇게 정한 까닭", "때문", "위해", "려고", "까닭", "라서", "어서", "아서"), say("달랐다면 어땠을지", "적으면", "많으면", "적었", "많았", "달라", "차이")]);
    const same = find(/같게|똑같|동일|일정하게|통제/, body);
    const list = same?.says.map((s) => s.match(/같게[^:]*:\s*(.+)$/)?.[1]).find(Boolean);
    const only = [say("바꾼 것 때문인지 알려고", "때문인지", "원인", "알 수 없", "비교", "만의"), say("다른 것이 끼어들면", "영향", "달라", "섞", "끼어")];
    if (same) add("같게 둔 것", list ? `${fillFrame("{}을/를", cut(list, 30).replace(/\.$/, ""))} 왜 똑같이 맞췄어요?` : "조건을 똑같이 맞춘 까닭이 뭐예요?", "안 맞췄다면 결과를 보고 무엇을 헷갈렸을지 말하면 돼요.", { ...same, says: same.says.slice(0, 2) }, only);
    else if (lab) add("같게 둔 것", "결과에 영향을 줄 만한 다른 조건은 어떻게 했어요?", "글에 같게 둔 것이 없어서 물어요. 맞춘 것과 못 맞춘 것을 나눠서 말하세요.", none, only);
    if (!again && !lab && !survey && how.says.length) add("방법", "왜 그 방법으로 알아봤어요? 다른 방법은 없었어요?", "생각해 봤지만 안 한 방법이 하나 있으면 같이 말해 보세요.", some(how, 2));
  }

  /* 표: 값, 튀는 값, 한 문장으로 */
  const tables = paper.sections.flatMap((s) => s.blocks.flatMap((b, i) => {
    if (b.t !== "table") return [];
    const next = s.blocks[i + 1];
    return [{ name: s.title.replace(/^\d+\.\s*/, ""), title: b.title, rows: b.rows, cols: next?.t === "chart" ? next.data.series.map((x) => x.name) : [] }];
  }));
  for (const t of tables.slice(0, 2)) {
    const rows = plot(t.rows);
    const mean = rows[0].filter((h) => /평균/.test(h));
    const cols = t.cols.length ? t.cols : mean;
    const d = chartData({ rows: t.rows }, { cols });
    const facts = factsOf({ rows: t.rows, title: t.title }, { cols });
    if (!d || !facts.length) continue;
    const label = t.title || t.name;
    const s = d.series[0];
    const col = rows[0].indexOf(s.name);
    const [xUnit, unit] = [unitOf(rows, 0), unitOf(rows, col)];
    const x = bare(d.x);
    const at = (i: number) => {
      const v = /\d$/.test(d.labels[i]) ? d.labels[i] + xUnit : d.labels[i];
      return /\d\s*(일차?|주차?|개월|월|년|분|초|회)$/.test(v) ? `${v}에` : /^[\d.,\s]+/.test(v) && x ? `${fillFrame("{}이/가", x)} ${v}일 때` : `${v}의`;
    };
    const vals = s.values.map((v, i) => ({ v, i })).filter((y): y is { v: number; i: number } => y.v !== null);
    const low = vals.reduce((a, b) => (b.v < a.v ? b : a));
    const high = vals.reduce((a, b) => (b.v > a.v ? b : a));
    const [top, bottom] = [`${high.v}${unit}`, `${low.v}${unit}`];
    const name = facts[0].name;
    const trend = /에서 \S+(?:으로|로) \S+다\.$/.test(facts[0].text) ? [low.i > high.i ? DOWN : UP] : [];
    add(`표:${label}`, `${t.title ? `‘${t.title}’ ` : ""}표가 무엇을 보여 주는지 한 문장으로 말해 보세요.`, "숫자를 다 읽지 말고, 어떻게 달라졌는지와 가장 중요한 값 하나만 말하세요.", { name: t.name, says: facts.slice(0, 2).map((f) => f.text) }, [say(name, name, bare(name), name.split(" ")[0]), ...trend, say(`${top} 또는 ${bottom}`, top, bottom)]);
    for (const y of low.i === high.i ? [high] : [high, low]) {
      const value = `${y.v}${unit}`;
      add(`값:${label}:${d.labels[y.i]}`, `${at(y.i)} ${fillFrame("{}은/는", name)} 얼마였어요?`, "가장 큰 값과 가장 작은 값은 외워 두는 게 좋아요.", { name: t.name, says: [`${at(y.i)} ${value}`.replace("의 ", ": ")] }, [say(value, value)]);
    }
    // 되풀이한 값끼리 가장 크게 다른 줄
    const tries = rows[0].flatMap((h, i) => (/^\d+\s?(회|차|번)/.test(h) ? [i] : []));
    if (tries.length > 1) {
      const gap = rows.slice(1).map((r, i) => ({ i, n: tries.map((c) => Number(r[c])).filter((v) => !Number.isNaN(v)) })).filter((r) => r.n.length > 1).map((r) => ({ i: r.i, hi: Math.max(...r.n), lo: Math.min(...r.n) })).sort((a, b) => b.hi - b.lo - (a.hi - a.lo))[0];
      if (gap && gap.hi > gap.lo) add(`튀는 값:${label}`, `${at(gap.i)} 같은 실험인데 ${gap.lo}${unit}도 나오고 ${gap.hi}${unit}도 나왔네요. 왜 달랐을까요?`, "못 맞춘 조건이나 재는 방법에서 까닭을 찾아보세요. 정답은 없어요.", find(/오차|차이|달랐|고르지|온도|눈금/, body.filter((p) => p.role === "limit" || p.role === "mean")) ?? { name: t.name, says: [] }, [say("왜 달랐는지", "때문", "달라서", "까닭", "아서", "어서", "라서", "못")]);
    }
  }

  if (!record && !book) {
    const guess = find(/예상|가설|생각했|것이라고|것이다/, body.filter((p) => p.role === "ask" || p.role === "why"));
    const fact = tables.length ? factsOf({ rows: tables[0].rows, title: tables[0].title }, { cols: tables[0].cols })[0]?.text : (find(/\d/, body.filter((p) => p.role === "found"))?.says[0] ?? found.says[0]);
    if (guess) add("예상", "처음 예상이 맞았어요? 무엇을 보고 그렇게 말할 수 있어요?", "예상을 먼저 말하고, 결과의 숫자 하나를 이어서 말하세요. 틀렸어도 괜찮아요.", { name: guess.name, says: [guess.says[0], ...(fact ? [fact] : [])] }, [...pick([guess.says[0]], 2), say("결과의 숫자 하나", ...numbersIn(fact ?? "").filter((n) => n.unit).map((n) => n.text), "숫자")]);
    add("해석", "왜 그런 결과가 나왔다고 생각해요?", mean.says.length ? "가장 많이 막히는 질문이에요. ‘~해서 ~했다’로 한 단계씩 이어 말하세요." : "글에 까닭이 없어서 꼭 물어요. 배운 개념 하나와 이어 보세요.", some(mean, 4));
    const bold = find(/모든|항상|반드시|언제나|완전히|확실히|증명/, body.filter((p) => p.role === "end" || p.role === "mean"));
    if (bold) add("센 말", `${fillFrame("{}이라고/라고", `‘${bold.says[0].match(/모든|항상|반드시|언제나|완전히|확실히|증명/)![0]}’`)} 썼는데, 이 결과만으로 그렇게 말해도 될까요?`, "우리가 해 본 범위 안에서만 말하면 돼요. 글도 그렇게 고치는 게 좋아요.", some(bold, 1));
    if (/상관관계|관계가 있|영향을 (?:준|주|미)/.test(whole) && /설문|통계|조사/.test(whole)) add("원인", "두 가지가 같이 변한다고 해서 하나가 원인이라고 할 수 있을까요?", "둘 다에 영향을 주는 다른 것이 있을 수 있는지 떠올려 보세요.", find(/상관관계|관계가 있|영향을/) ?? none, [say("다른 원인", "다른", "제3", "원인"), say("어디까지 말할 수 있는지", "없", "확실", "더 조사", "실험")]);
    const regret = limit.says.length ? some(limit, 3) : find(/다음에는|한계|아쉬|못했|못 했|오차|부족/);
    add("아쉬운 점", "다시 한다면 무엇을 다르게 하겠어요?", regret ? "잘 안 된 것 하나와 고칠 방법 하나를 짝지어 말하세요." : "글에 없어도 거의 꼭 물어요. 잘 안 된 것 하나를 떠올려 두세요.", regret ?? none);
    if (o.team) add("맡은 일", "본인이 맡아서 한 일은 뭐예요?", "모둠 발표에서는 꼭 물어요. 내가 직접 한 것만 말하세요.", find(/맡|담당|역할/) ?? none);
    const cls = find(/./, body.filter((p) => /과목|단원|교과/.test(p.name))) ?? find(/단원|교과서|수업에서|수업 ?시간에 (?:\S+ )?(?:배|들|다루|다룬|본)|(?:과학|수학|국어|사회|역사|영어|물리학?|화학|정보)\S* 시간에/);
    add("수업", "어느 수업에서 배운 것과 이어져요?", cls ? "단원 이름과 배운 개념 하나를 같이 말하면 돼요." : "글에 없으면 자주 물어요. 과목과 단원 이름을 떠올려 두세요.", cls ?? none);
  }

  /* 어려운 말의 뜻 */
  const rate = record ? null : whole.match(/(?<![가-힣])([가-힣]{1,6}[율률])(?=[은는이가을를의에과와\s])/)?.[1];
  if (rate && rate.length > 2) add(`셈:${rate}`, `${fillFrame("{}은/는", `‘${rate}’`)} 어떻게 계산했어요?`, "표나 AI가 계산해 줬으면 여기서 막혀요. 무엇을 무엇으로 나눴는지 말하면 돼요.", find(new RegExp(rate)) ?? none, [say("무엇을 무엇으로 나눴는지", "나누", "나눈", "나눠", "분의", "중에", "중에서", "가운데", "비율", "전체")]);
  for (const w of termsOf(whole).slice(0, 3)) {
    const all = body.flatMap((p) => p.says.filter((s) => s.includes(w)).map((s) => ({ p, s })));
    const means = (s: string) => Number(new RegExp(`${w}(?:\\([^)]*\\))?(?:이란|란|은|는) .*(?:이다|말한다|뜻한다|뜻이다|현상)|(?:을|를) ${w}`).test(s));
    all.sort((a, b) => means(b.s) - means(a.s));
    add(`뜻:${w}`, `${fillFrame("{}이/가", `‘${w}’`)} 무슨 뜻이에요? 본인 말로 해 보세요.`, all[0] && means(all[0].s) ? "글에 적은 뜻을 그대로 외우지 말고, 이 탐구에서 본 것을 예로 들어 보세요." : "글에 뜻이 없어서 물어요. 이 탐구에서 무엇이 그렇게 됐는지로 말하면 돼요.", { name: all[0]?.p.name ?? "", says: all.slice(0, 2).map((x) => x.s) }, pick(all.slice(0, 1).map((x) => x.s), 6).filter((k) => !w.includes(k.show) && !k.show.includes(w) && !/^\d/.test(k.show)).slice(0, 3));
  }

  /* 자료 */
  const ref = parts.find((p) => p.role === "refs")?.says[0];
  if (ref) {
    const title = ref.match(/[『「<《]([^』」>》]+)[』」>》]/)?.[1] ?? ref.replace(/https?:\S+/g, "").replace(/\([^)]*\)/g, "").replace(/\s+/g, " ").trim().slice(0, 30);
    add("자료", `${title.length > 1 ? fillFrame("{}은/는", `‘${title}’`) : "참고한 자료는"} 누가 만든 자료예요? 왜 믿을 만하다고 봤어요?`, "누가, 언제 만들었는지를 말하면 돼요.", { name: "참고 자료", says: [ref] }, [say("누가 만들었는지", "기관", "정부", "대학", "연구", "교수", "기자", "박사", "선생님", "회사", "만든", "쓴"), say("믿은 까닭", "때문", "믿", "공식", "확인", "정확", "라서", "이라서")]);
  }
  return out;
}

/* ---------- 누가 쓴 부분인지 ---------- */

/** 이 문장들을 누가 썼는지. null: 직접 친 글이 아님(AI 제안, 가져온 파일). undefined: 모름 */
export function writerOf(runs: { text: string; userId: number | null }[], quote: string[]): number | null | undefined {
  const full = runs.map((r) => r.text).join("");
  const n = new Map<number | null, number>();
  for (const s of quote) {
    const at = full.indexOf(s);
    let from = 0;
    for (const r of at < 0 ? [] : runs) {
      const both = Math.min(from + r.text.length, at + s.length) - Math.max(from, at);
      if (both > 0) n.set(r.userId, (n.get(r.userId) ?? 0) + both);
      from += r.text.length;
    }
  }
  return [...n].sort((a, b) => b[1] - a[1])[0]?.[0];
}

/* ---------- 답 살펴보기 ---------- */

const flat = (s: string) => digits(s).replace(/[\s'"‘’“”·,.!?()~-]/g, "").toLowerCase();

export type Look = { said: string[]; missed: string[]; odd: string[] };

/** 답에서 무엇을 말했고 무엇을 빠뜨렸는지. odd: 글에 없는 숫자 */
export function lookAt(ask: Pick<Ask, "keys" | "q">, answer: string, whole: string): Look {
  const text = flat(answer);
  const nums = numbersIn(answer);
  const has = (w: string) => {
    const n = numbersIn(w)[0];
    return n && n.text === w ? nums.some((x) => x.value === n.value) : text.includes(flat(w));
  };
  const said = ask.keys.filter((k) => k.any.some(has)).map((k) => k.show);
  const known = new Set(numbersIn(whole + "\n" + ask.q).map((n) => n.value));
  return {
    said,
    missed: ask.keys.map((k) => k.show).filter((k) => !said.includes(k)),
    odd: [...new Set(nums.filter((n) => n.unit && !known.has(n.value) && Number(n.value) > 3).map((n) => n.text))],
  };
}

"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import AskSky from "@/components/AskSky";
import { CARRY } from "@/components/Carry";
import { headingLines } from "@/lib/docView";
import { againIn, applyEdits, editsFor, findGaps, fromBack, spaced, type Edit, type Gap } from "@/lib/gaps";
import { clean, isNo } from "@/lib/tone";
import { polish, warm } from "@/lib/polishClient";

const Made = dynamic(() => import("./Made"), { ssr: false });

/* ---------- AI 초안에 답해 보기: 문서의 "빈 곳 찾기"와 같은 코드로 이 브라우저에서 돈다 ---------- */
const SAMPLE = `1. 탐구 동기
평소 환경 문제에 관심이 많아 미세플라스틱을 조사하게 되었다.

2. 탐구 방법
비커에 물벼룩을 넣고 미세플라스틱의 농도를 다르게 하여 여러 번 관찰했다.

3. 탐구 결과
농도가 높을수록 물벼룩의 심장 박동이 크게 빨라졌다.

4. 결론
미세플라스틱은 해양 생태계에 큰 영향을 준다. 한 연구에 따르면 많은 물고기에서 미세플라스틱이 나왔다.

5. 느낀 점
이번 탐구를 통해 과학적 사고력을 기를 수 있었다. 앞으로도 꾸준히 공부할 계획이다.`;

/** 질문마다 눌러 볼 답 */
const SAY: Record<string, string[]> = {
  times: ["세 번", "하루에 두 번씩 5일"],
  degree: ["1분에 180번에서 240번으로", "1.3배 정도"],
  "need:class": ["통합과학 시간에 먹이그물 배우다가", "생명과학 생태계 단원"],
  "need:who": ["실험은 민수, 기록은 지은이가 했어", "둘이 같이 했어"],
  "need:limit": ["비커 온도를 똑같이 못 맞췄어", "물벼룩이 너무 적었어"],
  source: ["통합과학 교과서 132쪽", "기억 안 나"],
  ability: ["물벼룩이 안 움직여서 물 온도부터 다시 재 봤을 때", "그런 적 없어"],
  plan: ["겨울방학에 필터를 끼우고 다시 재 볼 거야", "물고기로도 해 볼래"],
};

type Range = [from: number, to: number];
/** ours: 우리가 답한 말이 들어간 자리. last: 방금 바뀐 문장 */
type Step = { text: string; kept: string[]; ours: Range[]; n: number; last: string };

/** 고친 만큼 자리를 옮기고, 답한 말이 들어간 자리를 더한다 */
function light(ours: Range[], text: string, edits: Edit[], said: string): Range[] {
  for (const [a, b, s] of fromBack(edits)) {
    const by = s.length - (b - a);
    ours = ours.filter(([x, y]) => y <= a || x >= b).map(([x, y]) => (x >= b ? [x + by, y + by] : [x, y]));
    const at = said ? s.indexOf(said) : -1;
    const from = at >= 0 ? at : s.length - s.trimStart().length;
    if (s.trim() && text) ours = [...ours, [a + from, a + (at >= 0 ? at + said.length : s.trimEnd().length)]];
  }
  return ours;
}

export default function Draft() {
  const [steps, setSteps] = useState<Step[]>([{ text: SAMPLE, kept: [], ours: [], n: 0, last: "" }]);
  const [own, setOwn] = useState(false); // 내 초안을 넣었는지
  const [paste, setPaste] = useState<string | null>(null); // 붙여 넣는 중
  const [say, setSay] = useState("");
  const [tidy, setTidy] = useState<Record<string, string>>({}); // 적은 답 → 글자리 AI가 다듬은 답
  const [busy, setBusy] = useState(false);
  const now = steps[steps.length - 1];
  const hidden = useMemo(() => new Set(now.kept), [now]);
  const gaps = useMemo(() => findGaps(now.text, "report", hidden).filter((g) => g.make || g.cuts), [now, hidden]);
  const first = useMemo(() => findGaps(steps[0].text, "report").filter((g) => g.make || g.cuts).length, [steps]);
  const g: Gap | undefined = gaps[0];
  const chips = own || !g ? [] : (Object.entries(SAY).find(([rule]) => g.id.startsWith(rule))?.[1] ?? []);

  // 적다가 멈추면 글자리 AI가 이 기기에서 답을 다듬는다
  useEffect(() => {
    const a = say.trim();
    if (!a || Object.hasOwn(tidy, a) || isNo(a)) return;
    const t = setTimeout(() => polish(a).then((p) => p && setTidy((d) => ({ ...d, [a]: p }))), 300);
    return () => clearTimeout(t);
  }, [say, tidy]);
  const better = (a: string) => {
    const p = Object.hasOwn(tidy, a.trim()) ? tidy[a.trim()] : "";
    return p && clean(p) !== clean(a) ? p : "";
  };

  /** typed: 직접 적은 답. 다듬은 답이 아직 없으면 잠깐 기다린다 */
  async function answer(said: string, typed = false) {
    if (!g) return;
    let a = said;
    if (typed && !isNo(said)) {
      setBusy(true);
      const p = better(said) || (await Promise.race([polish(said), new Promise<null>((r) => setTimeout(() => r(null), 3000))]));
      setBusy(false);
      if (p) a = p;
    }
    setSay("");
    const step = (x: Partial<Step>) => setSteps((s) => [...s, { ...now, n: now.n + 1, last: "", ...x }]);
    // 안 한 일이면 그 문장을 뺀다. 새로 넣는 자리였으면 그냥 넘어간다
    if (isNo(a) && !g.quote && !g.cuts) return step({ kept: [...now.kept, g.id] });
    const edits = editsFor(now.text, "report", g.id, isNo(a) || g.cuts ? () => "" : spaced((x) => x.make!(a)));
    if (!edits) return;
    const text = applyEdits(now.text, edits);
    step({
      text,
      kept: [...now.kept, ...againIn(text, "report", g, edits[0], hidden)],
      ours: light(now.ours, now.text, edits, clean(a)),
      last: edits[0][2].trim() || (g.cuts ? "AI가 남긴 말을 지웠어요." : "겪지 않은 일은 뺐어요."),
    });
  }
  function begin(text: string, mine: boolean) {
    setSteps([{ text, kept: [], ours: [], n: 0, last: "" }]);
    setOwn(mine);
    setPaste(null);
    setSay("");
  }

  // 지금 묻는 곳이 종이 안에서 보이게 (화면은 움직이지 않는다)
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current?.querySelector<HTMLElement>("mark.here");
    if (el && now.n) box.current!.scrollTo({ top: el.offsetTop - box.current!.clientHeight / 3, behavior: "smooth" });
  }, [g?.id, now]);

  const heads = headingLines(now.text);
  const marks: [number, number, string][] = [...now.ours.map(([a, b]): [number, number, string] => [a, b, "ours"]), ...(g?.quote ? [[g.start, g.start + g.quote.length, "here"] as [number, number, string]] : [])];
  let at = 0;
  const lines = now.text.split("\n").map((line, i) => {
    const start = at;
    at += line.length + 1;
    const cut = [...new Set([0, line.length, ...marks.flatMap(([a, b]) => [a - start, b - start]).filter((x) => x > 0 && x < line.length)])].sort((x, y) => x - y);
    return (
      <p key={i} className={heads.has(i) ? "head" : undefined}>
        {cut.slice(1).map((to, k) => {
          const on = marks.filter(([a, b]) => a <= start + cut[k] && b >= start + to).map((m) => m[2]);
          return on.length ? <mark key={k} className={on.join(" ")}>{line.slice(cut[k], to)}</mark> : line.slice(cut[k], to);
        })}
        {g && !g.quote && !g.cuts && g.start >= start && g.start <= start + line.length && <mark className="here slot" />}
      </p>
    );
  });

  const made = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = made.current;
    if (!el || near) return;
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { setNear(true); io.disconnect(); } }, { rootMargin: "900px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [near]);
  const title = own ? "우리 모둠 보고서" : "미세플라스틱과 물벼룩";
  const filled = g ? Math.min(now.n, first - 1) : first;

  return (
    <>
      <div className="try polish">
        <div className="try-main">
          {paste === null ? (
            <div className="polish-paper" ref={box} tabIndex={0} role="region" aria-label="보고서 초안">
              {lines}
            </div>
          ) : (
            <textarea className="polish-paper" aria-label="내 초안" placeholder="챗GPT나 제미나이가 써 준 글을 붙여 넣으세요" value={paste} maxLength={12000} autoFocus onChange={(e) => setPaste(e.target.value)} />
          )}
          <div className="row">
            {paste === null ? (
              <>
                <button type="button" className="btn-sm" onClick={() => setPaste("")}>
                  내 초안 넣어 보기
                </button>
                {(own || now.n > 0) && (
                  <button type="button" className="btn-sm btn-ghost" onClick={() => begin(SAMPLE, false)}>
                    {own ? "예시로 돌아가기" : "처음부터"}
                  </button>
                )}
              </>
            ) : (
              <>
                <button type="button" className="btn-sm btn-primary" disabled={paste.trim().length < 20} onClick={() => begin(paste.trim(), true)}>
                  빈 곳 찾기
                </button>
                <button type="button" className="btn-sm btn-ghost" onClick={() => setPaste(null)}>
                  그만두기
                </button>
                <small>붙여 넣은 글은 서버로 보내지 않아요.</small>
              </>
            )}
          </div>
        </div>

        <div className="try-side">
          <div className="gap-one">
            <AskSky n={filled} of={Math.max(first, 1)}>
              <b>
                {filled}
                <small> / {first}</small>
              </b>
              <p>{first ? "채운 빈 곳" : "빈 곳 없음"}</p>
            </AskSky>
            {g ? (
              <form
                className="gap big"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (clean(say) && !busy) answer(say, true);
                }}
              >
                <b>{g.ask}</b>
                {g.why && <small>{g.why}</small>}
                {g.cuts ? (
                  <button type="button" className="btn-primary" onClick={() => answer("")}>한 번에 지우기</button>
                ) : (
                  <div className="gap-in">
                    <input aria-label={g.ask} value={say} placeholder={g.hint || "대충 적어도 돼요"} maxLength={200} autoComplete="off" onFocus={warm} onChange={(e) => setSay(e.target.value)} />
                    <button type="submit" className="btn-sm" disabled={!clean(say) || busy}>{busy ? "다듬는 중…" : isNo(say) ? "빼기" : "넣기"}</button>
                  </div>
                )}
                {better(say) && <small aria-live="polite">글자리 AI가 다듬어서 넣어요: “{better(say)}”</small>}
                {chips.length > 0 && (
                  <div className="polish-say">
                    {chips.map((a) => (
                      <button key={a} type="button" className="try-fix" disabled={busy} onClick={() => answer(a)}>{a}</button>
                    ))}
                  </div>
                )}
              </form>
            ) : (
              <div className="gap big">
                <b>{first ? "우리만 쓸 수 있는 글이 됐어요" : "빈 곳이 없어요"}</b>
                {own ? (
                  <Link href="/signup" className="btn btn-primary" onClick={() => sessionStorage.setItem(CARRY, now.text)}>이 글로 모둠 보고서 만들기</Link>
                ) : (
                  <button type="button" className="btn-primary" onClick={() => setPaste("")}>내 초안으로 해 보기</button>
                )}
                <a href="#made" className="btn">한글 파일과 발표로 보기</a>
              </div>
            )}
            <div className="polish-last" aria-live="polite">
              {now.last && <p>{now.last}</p>}
              {steps.length > 1 && <button type="button" className="btn-sm btn-ghost" onClick={() => setSteps((s) => s.slice(0, -1))}>되돌리기</button>}
            </div>
          </div>
        </div>
      </div>

      <div ref={made} className="made" id="made">
        <h2 className="big-h2">한글 파일도, 발표 자료도</h2>
        <div className="made-in">{near && <Made text={now.text} title={title} />}</div>
      </div>
    </>
  );
}

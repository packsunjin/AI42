"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { Box, Square, X } from "lucide-react";
import Galaxy, { analyze } from "./Galaxy";
import { keywordGraph, keywords, sentencesWith } from "@/lib/keywords";
import { setCareer } from "@/app/actions";

/**
 * 화면 전체로 펼친 키워드 우주.
 * 둘러볼 때는 입체, 별을 고르면 평면으로 펼쳐서 읽기 쉽게. 오른쪽에 진로 별, 외톨이 별, 고른 낱말의 문장.
 */
export default function SpaceView({
  title,
  text,
  sources,
  career = "",
  owners,
  people,
  onClose,
  onFind,
}: {
  title: string;
  text: string;
  /** 모둠 전체 보기: 문장이 어느 문서에서 나왔는지 */
  sources?: { title: string; text: string }[];
  career?: string;
  owners?: Record<string, number>;
  people?: Record<number, { name: string; h: number }>;
  onClose: () => void;
  onFind?: (word: string) => void;
}) {
  const [pick, setPick] = useState<string | null>(null);
  const [flat, setFlat] = useState(false);
  const [goal, setGoal] = useState(career);
  const [draft, setDraft] = useState(career);
  const [colorBy, setColorBy] = useState<"idea" | "person">("idea");
  const [saving, startSave] = useTransition();
  const top = useMemo(() => keywords(text, 10), [text]);
  const info = useMemo(() => analyze(keywordGraph(text, 40, goal)), [text, goal]);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", esc);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const choose = (w: string | null) => {
    setPick(w);
    if (w) {
      setFlat(true); // 고르면 평면으로 펼쳐서 읽기 쉽게
      onFind?.(w);
    }
  };

  const lines = pick
    ? sources
      ? sources.flatMap((s) => sentencesWith(s.text, pick, 3).map((l) => ({ from: s.title, l })))
      : sentencesWith(text, pick, 8).map((l) => ({ from: "", l }))
    : [];

  return createPortal(
    <div className="space" role="dialog" aria-modal="true" aria-label={`${title} 키워드 우주`}>
      <div className="space-map">
        <div className="space-tools">
          <div className="space-seg" role="group" aria-label="보기 방식">
            <button type="button" aria-pressed={!flat} onClick={() => setFlat(false)}>
              <Box size={14} /> 입체
            </button>
            <button type="button" aria-pressed={flat} onClick={() => setFlat(true)}>
              <Square size={14} /> 평면
            </button>
          </div>
          {owners && people && (
            <div className="space-seg" role="group" aria-label="색 기준">
              <button type="button" aria-pressed={colorBy === "idea"} onClick={() => setColorBy("idea")}>
                생각 묶음별
              </button>
              <button type="button" aria-pressed={colorBy === "person"} onClick={() => setColorBy("person")}>
                쓴 사람별
              </button>
            </div>
          )}
          <span className="space-hint">{flat ? "끌면 다시 입체로 돌아가요" : "끌어서 돌려 보세요. 별을 누르면 평면으로 펼쳐져요"}</span>
        </div>
        <Galaxy
          text={text}
          width={1200}
          height={760}
          max={40}
          selected={pick}
          onSelect={choose}
          goal={goal}
          owners={owners}
          people={people}
          colorBy={colorBy}
          flat={flat}
          onFlatChange={setFlat}
        />
        {colorBy === "person" && people && (
          <div className="space-legend">
            {Object.entries(people).map(([id, p]) => (
              <span key={id}>
                <i style={{ background: `hsl(${p.h} 85% 70%)` }} />
                {p.name}
              </span>
            ))}
          </div>
        )}
      </div>

      <aside className="space-side">
        <div className="space-head">
          <div>
            <small>키워드 우주</small>
            <h2>{title}</h2>
          </div>
          <button type="button" className="space-x" onClick={onClose} aria-label="닫기">
            <X />
          </button>
        </div>

        <form
          className="space-goal"
          onSubmit={(e) => {
            e.preventDefault();
            startSave(async () => setGoal(await setCareer(draft)));
          }}
        >
          <label htmlFor="career">내 진로</label>
          <div>
            <input
              id="career"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="예: 해양생물학, 환경공학"
              maxLength={40}
            />
            <button type="submit" disabled={saving}>
              {saving ? "저장 중" : "띄우기"}
            </button>
          </div>
        </form>
        {info.hasGoal &&
          (info.goalLinks.length ? (
            <p className="space-note ok">
              진로 별과 이어진 말: {info.goalLinks.slice(0, 6).map((x) => x.word).join(", ")}
            </p>
          ) : (
            <p className="space-note warn">
              아직 진로와 이어진 문장이 없어요. 탐구한 내용이 &quot;{goal}&quot;와 어떻게 이어지는지 한 문장 써 보세요.
            </p>
          ))}

        {info.lonely.length > 0 && (
          <div className="space-block">
            <h3>외톨이 별</h3>
            <p className="space-help">다른 생각과 아직 안 이어진 말이에요. 더 파고들 거리예요.</p>
            <div className="space-chips">
              {info.lonely.slice(0, 10).map((w) => (
                <button key={w} type="button" aria-pressed={pick === w} onClick={() => choose(pick === w ? null : w)}>
                  {w}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="space-block">
          <h3>많이 쓴 말</h3>
          <ol className="space-top">
            {top.map((k) => (
              <li key={k.word}>
                <button type="button" aria-pressed={pick === k.word} onClick={() => choose(pick === k.word ? null : k.word)}>
                  <span>{k.word}</span>
                  <b>{k.n}번</b>
                </button>
              </li>
            ))}
          </ol>
        </div>

        {pick && (
          <div className="space-lines">
            <h3>&quot;{pick}&quot;가 나온 문장</h3>
            {lines.length ? (
              <ul>
                {lines.map((x, i) => (
                  <li key={i}>
                    {x.from && <small>{x.from}</small>}
                    {x.l}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="space-help">문장을 찾지 못했어요.</p>
            )}
          </div>
        )}
      </aside>
    </div>,
    document.body,
  );
}

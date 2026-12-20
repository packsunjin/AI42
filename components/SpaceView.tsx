"use client";

import { useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";
import Galaxy from "./Galaxy";
import { keywords, sentencesWith } from "@/lib/keywords";

/** 화면 전체로 펼친 키워드 우주. 오른쪽에서 별을 고르면 그 낱말이 들어간 문장을 보여 준다. */
export default function SpaceView({
  title,
  text,
  sources,
  onClose,
  onFind,
}: {
  title: string;
  text: string;
  /** 모둠 전체 보기: 문장이 어느 문서에서 나왔는지 */
  sources?: { title: string; text: string }[];
  onClose: () => void;
  onFind?: (word: string) => void;
}) {
  const [pick, setPick] = useState<string | null>(null);
  const top = useMemo(() => keywords(text, 12), [text]);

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

  const lines = pick
    ? sources
      ? sources.flatMap((s) => sentencesWith(s.text, pick, 3).map((l) => ({ from: s.title, l })))
      : sentencesWith(text, pick, 8).map((l) => ({ from: "", l }))
    : [];

  return (
    <div className="space" role="dialog" aria-modal="true" aria-label={`${title} 키워드 우주`}>
      <div className="space-map">
        <Galaxy text={text} width={1200} height={780} max={40} selected={pick} onSelect={(w) => {
          setPick(w);
          if (w) onFind?.(w);
        }} />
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
        <p className="space-help">
          큰 별일수록 많이 쓴 말이고, 같은 문장에 함께 나온 말끼리 선으로 이어져요. 같은 색 성운은 서로 자주 엮인 생각
          묶음이에요.
        </p>
        <ol className="space-top">
          {top.map((k) => (
            <li key={k.word}>
              <button type="button" aria-pressed={pick === k.word} onClick={() => setPick(pick === k.word ? null : k.word)}>
                <span>{k.word}</span>
                <b>{k.n}번</b>
              </button>
            </li>
          ))}
        </ol>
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
    </div>
  );
}

"use client";

import { useState } from "react";
import "@/app/styles/present.css";
import type { Slide, SlidePic } from "@/lib/deck";
import { fitTalk, missingPics, shareOf, talkSeconds } from "@/lib/talk";
import { sayTime } from "@/lib/useShow";
import { secondsOf } from "@/lib/brief";
import { toast } from "./Toast";

/** 대본을 고른 시간에 맞추기, 장마다 말할 시간 */
export function TalkFit({ slides, minutes, more, apply, now, readOnly }: { slides: Slide[]; minutes: number; more: () => Map<string, string>; apply: (s: Slide[]) => void; now?: Slide; readOnly: boolean }) {
  const [undo, setUndo] = useState<Slide[] | null>(null);
  const goal = minutes * 60;
  const total = talkSeconds(slides);
  const near = Math.abs(total - goal) <= goal * 0.08;
  const mine = now && shareOf(slides, goal).get(now.id);
  return (
    <div className="talk-fit">
      {mine !== undefined && now && (
        <p className="ui-meta">
          이 장 {sayTime(secondsOf(now.script))} / 알맞은 길이 {sayTime(mine)}
        </p>
      )}
      {!readOnly && (
        <div className="row">
          <button
            type="button"
            className="btn btn-sm"
            disabled={near}
            onClick={() => {
              const r = fitTalk(slides, goal, more());
              if (!r.cut && !r.added) return toast("더 맞출 문장이 없어요");
              setUndo(slides);
              apply(r.slides);
              toast(`${r.cut ? `${r.cut}문장 뺐어요` : `${r.added}문장 더했어요`}. ${sayTime(r.after)}`);
            }}
          >
            {near ? `${minutes}분에 맞아요` : `대본을 ${minutes}분에 맞추기`}
          </button>
          {undo && (
            <button type="button" className="btn btn-sm" onClick={() => (apply(undo), setUndo(null))}>
              되돌리기
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** 문서의 그래프와 사진 중 발표에 아직 없는 것 */
export function TalkPics({ pictures, slides, add, readOnly }: { pictures: [string, SlidePic][]; slides: Slide[]; add: (name: string, pic: SlidePic) => void; readOnly: boolean }) {
  const all = pictures.filter(([, p]) => p.t !== "table");
  if (!all.length) return null;
  const miss = missingPics(pictures, slides);
  return (
    <section className="ui-sheet talk-pics">
      <div className="ui-sheet-head">
        <h2>보고서 그림</h2>
        <span className={`ui-pill ${miss.length ? "" : "is-ok"}`}>
          {all.length - miss.length}/{all.length} 들어감
        </span>
      </div>
      {miss.length > 0 && (
        <ul className="ui-list">
          {miss.map(([name, p]) => (
            <li key={name} className="ui-row">
              <span className="ui-row-main">
                <span className="ui-row-title">{name}</span>
              </span>
              {!readOnly && (
                <button type="button" className="btn btn-sm" onClick={() => add(name, p)}>
                  넣기
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

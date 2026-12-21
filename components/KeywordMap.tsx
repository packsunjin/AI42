"use client";

import { useMemo } from "react";
import HeadIcon from "./HeadIcon";
import { Orbit } from "lucide-react";
import { Maximize2 } from "lucide-react";
import Galaxy from "./Galaxy";
import SpaceView from "./SpaceView";
import { keywords } from "@/lib/keywords";

/** 문서 옆의 작은 키워드 우주. 누르면 화면 전체로 펼친다. AI 없이 브라우저에서 센다. */
export default function KeywordMap({
  docId,
  serverAi,
  title,
  text,
  career,
  open,
  setOpen,
  onFind,
}: {
  docId: number;
  serverAi: boolean;
  title: string;
  text: string;
  career: string;
  open: boolean;
  setOpen: (v: boolean) => void;
  onFind: (word: string) => void;
}) {
  const enough = useMemo(() => keywords(text).length >= 3, [text]);
  return (
    <section className="card">
      <div className="card-head">
        <h2><HeadIcon icon={Orbit} color="#529cca" />키워드 우주</h2>
        {enough && (
          <button type="button" className="btn-ghost btn-sm" onClick={() => setOpen(true)}>
            <Maximize2 size={14} /> 크게 보기
          </button>
        )}
      </div>
      {enough ? (
        <button type="button" className="galaxy-thumb" onClick={() => setOpen(true)} aria-label="키워드 우주 크게 보기">
          <Galaxy text={text} width={360} height={240} max={18} compact goal={career} />
        </button>
      ) : (
        <p className="empty">문장을 몇 줄 쓰면 자주 쓴 낱말이 별이 되고, 같이 나온 낱말끼리 별자리로 이어져요.</p>
      )}
      {open && <SpaceView title={title} text={text} career={career} target={{ docId }} serverAi={serverAi} onClose={() => setOpen(false)} onFind={onFind} />}
    </section>
  );
}

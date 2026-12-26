"use client";

import { useMemo } from "react";
import HeadIcon from "./HeadIcon";
import { Orbit } from "lucide-react";
import { Maximize2 } from "lucide-react";
import { keywords } from "@/lib/keywords";
import { lazyView } from "./Later";

const SpaceView = lazyView(() => import("./SpaceView")); // 크게 볼 때 받는다
// 미리보기 별자리도 글을 칠 수 있게 된 다음에 받는다. 받는 동안 (받지 못해도) 자리만 잡아 둔다
const Spot = () => <svg className="galaxy" viewBox="0 0 360 240" aria-hidden />;
const Galaxy = lazyView(() => import("./Galaxy"), Spot, Spot);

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
        <h2><HeadIcon icon={Orbit} color="#3d7bff" />키워드 우주</h2>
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

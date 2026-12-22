"use client";

import Galaxy from "./Galaxy";

/** 제목 띠 뒤에서 천천히 도는 이 모둠(문서)의 별자리. 꾸밈이라 누르거나 고를 수 없다 */
export default function HeadSky({ text, goal }: { text: string; goal?: string }) {
  if (text.replace(/\s/g, "").length < 20) return null;
  return (
    <div className="head-sky" aria-hidden inert>
      <Galaxy text={text} width={1000} height={460} max={24} goal={goal} bare cover />
    </div>
  );
}

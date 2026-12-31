"use client";

import { useEffect, useState } from "react";
import { lazyView, nothing } from "./Later";

// 꾸밈이라 글을 칠 수 있게 된 다음에 받는다 (별자리 그리는 코드가 커서, 느린 폰에서 문서를 빨리 열려고)
const Galaxy = lazyView(() => import("./Galaxy"), nothing);

/** 제목 띠 뒤에서 천천히 도는 이 모둠(문서)의 별자리. 꾸밈이라 누르거나 고를 수 없다.
 *  폰(640px 이하)에서는 제목·버튼 뒤에 깔리기만 해서 그리지 않는다 (별자리 코드도 안 받는다) */
export default function HeadSky({ text, goal, skip }: { text: string; goal?: string; skip?: string[] }) {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const m = matchMedia("(min-width: 641px)");
    const f = () => setWide(m.matches);
    f();
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, []);
  if (!wide || text.replace(/\s/g, "").length < 20) return null;
  return (
    <div className="head-sky" aria-hidden inert>
      <Galaxy text={text} width={1000} height={460} max={24} goal={goal} skip={skip} bare cover />
    </div>
  );
}

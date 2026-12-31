"use client";

import { useEffect, useRef, useState } from "react";
import { lazyView, nothing } from "../Later";

/** 소개 화면 아래쪽 별자리: 첫 화면을 그린 다음에 받는다 (별자리 그리기 코드가 크다) */
const Sky = lazyView<{ text: string; goal: string }>(() => import("./SkyDemo"), nothing);

/** 별자리 칸이 화면 가까이 올 때 받고 그린다 (별 자리 잡기가 느린 폰에서 몇 초 걸려서, 첫 화면을 막지 않게) */
export default function SkyLazy(props: { text: string; goal: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current?.parentElement;
    if (!el) return;
    const io = new IntersectionObserver((es) => {
      if (es.some((e) => e.isIntersecting)) {
        setNear(true);
        io.disconnect();
      }
    }, { rootMargin: "800px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return near ? <Sky {...props} /> : <span ref={ref} hidden />;
}

"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

/** 새 문서 만들기처럼 서버 액션으로 화면이 넘어가면 Next 가 맨 위로 올려 주지 않는다. 뒤로 가기는 보던 자리 그대로 둔다. */
export default function ScrollTop() {
  const path = usePathname();
  const last = useRef(path);
  const back = useRef(false);
  useEffect(() => {
    const onBack = () => (back.current = true);
    window.addEventListener("popstate", onBack);
    return () => window.removeEventListener("popstate", onBack);
  }, []);
  useEffect(() => {
    if (path !== last.current && !back.current && !location.hash) window.scrollTo({ top: 0, behavior: "instant" });
    last.current = path;
    back.current = false;
  }, [path]);
  return null;
}

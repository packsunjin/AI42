"use client";

import { useRef, useState } from "react";
import { newView } from "../Cosmos";
import Galaxy from "../Galaxy";
import ZoomButtons from "../ZoomButtons";

/** 소개 화면의 돌려 볼 수 있는 별자리. 칸 모양에 맞춰 그려서 빈 곳 없이 채운다 (넓은 화면은 오른쪽 칸, 휴대폰은 글 아래) */
export default function SkyDemo({ text, goal }: { text: string; goal: string }) {
  const view = useRef(newView());
  const [size] = useState(() => (window.matchMedia("(min-width: 1024px)").matches ? { w: 1040, h: 820 } : { w: 400, h: 540 }));
  return (
    <>
      <Galaxy text={text} width={size.w} height={size.h} max={size.w > 600 ? 26 : 20} goal={goal} cover view={view} />
      <ZoomButtons view={view} />
    </>
  );
}

"use client";

import { useRef } from "react";
import { newView } from "../Cosmos";
import Galaxy from "../Galaxy";
import ZoomButtons from "../ZoomButtons";

/** 소개 화면의 돌려 볼 수 있는 별자리 */
export default function SkyDemo({ text, goal }: { text: string; goal: string }) {
  const view = useRef(newView());
  return (
    <>
      <Galaxy text={text} width={1500} height={900} max={26} goal={goal} cover view={view} />
      <ZoomButtons view={view} />
    </>
  );
}

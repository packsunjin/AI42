"use client";

import { useState } from "react";
import { Maximize2 } from "lucide-react";
import Galaxy from "./Galaxy";
import SpaceView from "./SpaceView";

/** 모둠 문서 전체를 합친 키워드 우주 */
export default function TeamSpace({ title, sources }: { title: string; sources: { title: string; text: string }[] }) {
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState<string | null>(null);
  const text = sources.map((s) => s.text).join("\n");
  return (
    <>
      <div className="relative">
        <Galaxy text={text} width={1200} height={680} max={40} selected={pick} onSelect={setPick} />
        <button type="button" className="btn btn-sm absolute right-4 top-4" onClick={() => setOpen(true)}>
          <Maximize2 size={14} /> 화면 가득 보기
        </button>
      </div>
      {open && <SpaceView title={title} text={text} sources={sources} onClose={() => setOpen(false)} />}
    </>
  );
}

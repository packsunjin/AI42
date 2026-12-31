"use client";

import { useState } from "react";
import { Maximize2 } from "lucide-react";
import Galaxy from "./Galaxy";
import SpaceView from "./SpaceView";

/** 모둠 문서 전체를 합친 키워드 우주. 미리보기는 평면, 누르면 화면 가득 입체로. */
export default function TeamSpace({
  teamId,
  serverAi,
  title,
  sources,
  career,
  owners,
  people,
}: {
  teamId: number;
  serverAi: boolean;
  title: string;
  sources: { title: string; text: string }[];
  career: string;
  owners: Record<string, number>;
  people: Record<number, { name: string; h: number }>;
}) {
  const [open, setOpen] = useState(false);
  const text = sources.map((s) => s.text).join("\n");
  const skip = Object.values(people).map((p) => p.name); // 모둠원 이름은 별로 안 띄운다
  return (
    <>
      <button type="button" className="galaxy-thumb relative" onClick={() => setOpen(true)} aria-label="키워드 우주 화면 가득 보기">
        <Galaxy text={text} width={1200} height={620} max={40} compact goal={career} skip={skip} />
        <span className="btn btn-sm absolute right-4 top-4">
          <Maximize2 size={14} /> 입체로 둘러보기
        </span>
      </button>
      {open && (
        <SpaceView
          title={title}
          text={text}
          sources={sources}
          career={career}
          owners={owners}
          people={people}
          skip={skip}
          target={{ teamId }}
          serverAi={serverAi}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

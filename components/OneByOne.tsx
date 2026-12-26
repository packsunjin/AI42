"use client";

import { useEffect, useState } from "react";
import { Mic } from "lucide-react";
import AskSky from "./AskSky";
import Sheet from "./Sheet";
import type { Gap } from "@/lib/gaps";
import { useVoice } from "@/lib/useVoice";

/** 한 문제씩 볼 때 질문 옆에 더 붙는 것 */
export type Big = { mic: React.ReactNode; later: () => void };

/** 빈 곳 질문을 한 문제씩 크게 묻는다. 답할 때마다 별이 켜지고, 말로도 답할 수 있다 */
export default function OneByOne({ gaps, active, count, said, answer, item, msg, undo, end, onClose }: {
  gaps: Gap[];
  active: string;
  count: number; // 지금까지 답한 수
  said: (g: Gap) => string;
  answer: (id: string, v: string) => void;
  item: (g: Gap, big: Big) => React.ReactNode; // 질문 하나 (GapPanel 과 같은 것)
  msg: string;
  undo?: () => void;
  end: React.ReactNode; // 다 답했을 때 보여 줄 단추
  onClose: () => void;
}) {
  const list = gaps.filter((g) => g.make || g.cuts);
  const [first] = useState(count + list.length); // 시작할 때의 수. 답하다가 질문이 늘어도 별자리는 그대로
  const [late, setLate] = useState<string[]>([]); // 나중에 하기로 한 것
  const queue = list.filter((g) => !late.includes(g.id));
  const now = queue.find((g) => g.id === active) ?? queue[0];
  const voice = useVoice(now ? said(now) : "", (v) => now && answer(now.id, v.slice(0, 500)));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => voice.again(), [now?.id]);

  const mic = voice.can && (
    <button type="button" className="ask-mic" aria-label="말로 답하기" aria-pressed={voice.on} onClick={voice.toggle}>
      <Mic size={18} aria-hidden />
    </button>
  );
  return (
    <Sheet title="한 문제씩 답하기" onClose={onClose}>
      <div className="gap-one">
        <AskSky n={now ? Math.min(count, first - 1) : first} of={first} say={["질문에 다 답했어요.", "개를 답했어요", "답할 때마다 별이 켜져요"]} />
        {now ? (
          item(now, { mic, later: () => setLate([...late, now.id]) })
        ) : (
          <div className="row">
            {late.length > 0 && <button type="button" onClick={() => setLate([])}>미룬 질문 {late.length}개 다시 보기</button>}
            {end}
          </div>
        )}
      </div>
      <div className="row sheet-foot">
        <span role="status">{voice.error || msg}</span>
        <span className="spacer" />
        {undo && <button type="button" className="btn-sm btn-ghost" onClick={undo}>되돌리기</button>}
      </div>
    </Sheet>
  );
}

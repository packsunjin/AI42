"use client";

import { useMemo, useRef, useState } from "react";
import { Undo2 } from "lucide-react";
import { checkRecord, countText, dropSentence, replaceFlag, safeWord, type Flag } from "@/lib/neis";
import Deeds from "@/components/Deeds";
import * as TabsPrimitive from "@radix-ui/react-tabs";

// components/ui/tabs.tsx 와 같은 모양. 그 파일의 cn(tailwind-merge)이 소개 화면 JS를 9KB 키워서, 합친 결과를 그대로 적었다
const TAB_LIST = "inline-flex items-center gap-1 rounded-xl bg-secondary p-1 w-max max-w-none flex-nowrap";
const TAB = "rounded-lg py-1.5 text-sm font-semibold text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-xs px-2.5 sm:px-4";

/* ---------- 직접 써 보기: 항목 한도 + NEIS 바이트 + 기재 주의 ---------- */
const ITEMS = [
  { id: "setuk", label: "교과 세특", bytes: 1500 },
  { id: "autonomy", label: "자율·자치", bytes: 1500 },
  { id: "club", label: "동아리", bytes: 1500 },
  { id: "career", label: "진로", bytes: 1500 },
  { id: "behavior", label: "행동특성", bytes: 900 },
];
const SAMPLE =
  "미세플라스틱이 바다 생물에 미치는 영향을 주제로 모둠 탐구를 이끎. 비커 세 개에 같은 조건을 두고 세 번 반복 실험해 농도와 섭취량의 관계를 확인함. 서울대학교 교수의 논문을 참고하고 TOEIC 공부로 익힌 영어 자료를 번역해 발표함.";

/** 입력칸 바로 뒤에 깔아서, 쓰는 자리에 그대로 밑줄을 긋는다 */
function Underlines({ text, flags }: { text: string; flags: Flag[] }) {
  const out: React.ReactNode[] = [];
  let at = 0;
  flags.forEach((f, i) => {
    out.push(text.slice(at, f.start), <mark key={i}>{text.slice(f.start, f.end)}</mark>);
    at = f.end;
  });
  return (
    <div className="try-back" aria-hidden>
      {out}
      {text.slice(at) + "\n"}
    </div>
  );
}

export function Playground() {
  const [item, setItem] = useState(ITEMS[0]);
  const [text, setText] = useState(SAMPLE);
  const [undo, setUndo] = useState<string | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const { chars, bytes } = countText(text);
  const flags = useMemo(() => checkRecord(text), [text]);
  const over = bytes > item.bytes;
  const fix = (next: string) => {
    setUndo(text);
    setText(next);
  };
  const show = (f: Flag) => {
    box.current?.focus();
    box.current?.setSelectionRange(f.start, f.end);
  };

  return (
    <div className="try">
      <div className="try-main">
        <TabsPrimitive.Root data-slot="tabs" className="flex flex-col gap-4" value={item.id} onValueChange={(v) => setItem(ITEMS.find((x) => x.id === v)!)}>
          <TabsPrimitive.List data-slot="tabs-list" aria-label="생기부 항목" className={TAB_LIST}>
            {ITEMS.map((x) => (
              <TabsPrimitive.Trigger data-slot="tabs-trigger" key={x.id} value={x.id} aria-controls="try" className={TAB}>
                {x.label}
              </TabsPrimitive.Trigger>
            ))}
          </TabsPrimitive.List>
        </TabsPrimitive.Root>
        <label className="sr-only" htmlFor="try">
          {item.label} 재료 써 보기
        </label>
        <div className="try-paper">
          <Underlines text={text} flags={flags} />
          <textarea
            id="try"
            ref={box}
            value={text}
            placeholder="탐구에서 내가 한 일"
            spellCheck={false}
            onChange={(e) => {
              setText(e.target.value);
              setUndo(null);
            }}
          />
        </div>
        <div className={over ? "try-count over" : "try-count"}>
          <div className="try-bar">
            <i style={{ width: `${Math.min(100, (bytes / item.bytes) * 100)}%` }} />
          </div>
          <p>
            <b>{bytes.toLocaleString()}</b> / {item.bytes.toLocaleString()}바이트
            <span>{over ? `${(bytes - item.bytes).toLocaleString()}바이트 초과` : `한글 ${Math.floor((item.bytes - bytes) / 3).toLocaleString()}자 남음`}</span>
            <small>{chars.toLocaleString()}자</small>
          </p>
        </div>
      </div>

      <div className="try-side" aria-live="polite">
        <h3>{flags.length ? `못 쓰는 말 ${flags.length}개` : text.trim() ? "못 쓰는 말 없음" : "쓴 글이 없어요"}</h3>
        <ul>
          {flags.map((f) => {
            const word = safeWord(f.text);
            return (
              <li key={f.start}>
                <button type="button" className="try-word" onClick={() => show(f)} title="글에서 찾기">
                  {f.text}
                </button>
                <p>{f.why}</p>
                {word ? (
                  <button type="button" className="try-fix" onClick={() => fix(replaceFlag(text, f, word))}>
                    &apos;{word}&apos; 넣기
                  </button>
                ) : (
                  <button type="button" className="try-fix" onClick={() => fix(dropSentence(text, f))}>
                    이 문장 빼기
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        {undo !== null ? (
          <button
            type="button"
            className="try-undo"
            onClick={() => {
              setText(undo);
              setUndo(null);
            }}
          >
            <Undo2 size={15} /> 되돌리기
          </button>
        ) : (
          text !== SAMPLE && (
            <button type="button" className="try-undo" onClick={() => setText(SAMPLE)}>
              <Undo2 size={15} /> 예시로 돌아가기
            </button>
          )
        )}
      </div>
    </div>
  );
}

/* ---------- 기여도: 글자 수가 아니라 한 일 ---------- */
const PEOPLE = ["지은", "민수", "서준", "도윤"];
const DID: [string, string[]][] = [
  ["쓴 칸", ["4칸", "2칸", "2칸", ""]],
  ["모은 자료", ["2개", "6개", "1개", ""]],
  ["맡은 일", ["2개", "3개", "1개", "1개"]],
  ["발표", ["", "", "3분 10초", ""]],
  ["말로 설명", ["질문 5개", "질문 3개", "질문 4개", ""]],
];

export function Contrib() {
  return (
    <div className="deeds land-deeds">
      <Deeds people={PEOPLE} rows={DID.map(([name, says]) => ({ name, cells: says.map((say) => ({ n: parseFloat(say.replace(/\D*/, "")) || 0, say })) }))} />
    </div>
  );
}

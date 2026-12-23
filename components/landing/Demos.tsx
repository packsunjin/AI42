"use client";

import { useMemo, useRef, useState } from "react";
import { motion } from "motion/react";
import { Check, Eye, Lock, Undo2, X } from "lucide-react";
import { checkRecord, countText, dropSentence, replaceFlag, safeWord, type Flag } from "@/lib/neis";
import Deeds from "@/components/Deeds";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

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
        <Tabs value={item.id} onValueChange={(v) => setItem(ITEMS.find((x) => x.id === v)!)}>
          <TabsList aria-label="생기부 항목" className="w-max max-w-none flex-nowrap">
            {ITEMS.map((x) => (
              <TabsTrigger key={x.id} value={x.id} className="px-2.5 text-[#b4bde6] data-[state=active]:bg-[#dfe6ff] data-[state=active]:text-[#10132e] sm:px-4">
                {x.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <label className="sr-only" htmlFor="try">
          {item.label} 재료 써 보기
        </label>
        <div className="try-paper">
          <Underlines text={text} flags={flags} />
          <textarea
            id="try"
            ref={box}
            value={text}
            placeholder="탐구에서 내가 한 일을 써 보세요"
            spellCheck={false}
            onChange={(e) => {
              setText(e.target.value);
              setUndo(null);
            }}
          />
        </div>
        <div className={over ? "try-count over" : "try-count"}>
          <div className="try-bar">
            <motion.i animate={{ width: `${Math.min(100, (bytes / item.bytes) * 100)}%` }} transition={{ type: "spring", stiffness: 220, damping: 30 }} />
          </div>
          <p>
            <b>{bytes.toLocaleString()}</b> / {item.bytes.toLocaleString()}바이트
            <span>{over ? `${(bytes - item.bytes).toLocaleString()}바이트 넘었어요` : `한글 ${Math.floor((item.bytes - bytes) / 3).toLocaleString()}자 더 쓸 수 있어요`}</span>
            <small>지금 {chars.toLocaleString()}자</small>
          </p>
        </div>
      </div>

      <div className="try-side" aria-live="polite">
        <h3>{flags.length ? `이 말은 생기부에 못 써요 (${flags.length})` : text.trim() ? "못 쓰는 말이 없어요" : "아직 쓴 글이 없어요"}</h3>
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
        {!flags.length && text.trim() && (
          <p className="try-ok">
            <Check size={18} /> 마지막 판단은 선생님이 하세요. 내기 전에 한 번 더 보여 드리세요.
          </p>
        )}
        {undo !== null ? (
          <button
            type="button"
            className="try-undo"
            onClick={() => {
              setText(undo);
              setUndo(null);
            }}
          >
            <Undo2 size={15} /> 방금 고친 것 되돌리기
          </button>
        ) : (
          text !== SAMPLE && (
            <button type="button" className="try-undo" onClick={() => setText(SAMPLE)}>
              <Undo2 size={15} /> 예시 글로 돌아가기
            </button>
          )
        )}
      </div>
    </div>
  );
}

/* ---------- 기여도 ---------- */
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
    <Card className="deeds lg:col-span-2">
      <div>
        <CardTitle>누가 무엇을 했는지</CardTitle>
        <CardDescription>실험, 사진, 발표처럼 앱 밖에서 한 일도 적어요. 다른 모둠원이 맞다고 눌러 주면 이름이 같이 남아요.</CardDescription>
      </div>
      <Deeds people={PEOPLE} rows={DID.map(([name, says]) => ({ name, cells: says.map((say) => ({ n: parseFloat(say.replace(/\D*/, "")) || 0, say })) }))} />
    </Card>
  );
}

/* ---------- AI 제안 수락 ---------- */
export function Suggest() {
  const [state, setState] = useState<"wait" | "yes" | "no">("wait");
  return (
    <Card>
      <div>
        <CardTitle>AI는 제안만 해요</CardTitle>
        <CardDescription>모둠원마다 자기 AI를 데려와요. 넣을지는 사람이 정해요.</CardDescription>
      </div>
      <div className="rounded-xl border border-border bg-background p-4 text-[16px] leading-8">
        농도가 높을수록 더 많이 먹는다는 것을{" "}
        {state === "yes" ? (
          <motion.span initial={{ backgroundColor: "#eaf0ff" }} animate={{ backgroundColor: "rgba(0,0,0,0)" }} transition={{ duration: 1.2 }} className="text-ai">
            실험으로 확인했다.
          </motion.span>
        ) : state === "no" ? (
          "조사함."
        ) : (
          <>
            <del className="text-redpen decoration-redpen decoration-2">조사함.</del>{" "}
            <ins className="border-b-2 border-ai text-ai no-underline">실험으로 확인했다.</ins>
          </>
        )}
      </div>
      <div className="flex items-center gap-2 text-sm">
        <Badge variant="ai">민수의 AI</Badge>
        <span className="text-muted-foreground">직접 한 실험이 드러나요</span>
      </div>
      <div className="flex gap-2">
        {state === "wait" ? (
          <>
            <Button size="sm" onClick={() => setState("yes")}>
              <Check /> 수락
            </Button>
            <Button size="sm" variant="outline" onClick={() => setState("no")}>
              <X /> 거절
            </Button>
          </>
        ) : (
          <>
            <Badge variant={state === "yes" ? "ok" : "outline"}>{state === "yes" ? "지은이 수락했어요" : "거절했어요"}</Badge>
            <Button size="sm" variant="ghost" onClick={() => setState("wait")}>
              다시 보기
            </Button>
          </>
        )}
      </div>
    </Card>
  );
}

/* ---------- 선생님 읽기 전용 ---------- */
export function Teacher() {
  return (
    <Card>
      <div>
        <CardTitle>선생님은 보기만</CardTitle>
        <CardDescription>선생님 초대 코드로 들어오면 쓰는 과정이 실시간으로 보여요. 고칠 수는 없어요.</CardDescription>
      </div>
      <div className="flex flex-col gap-2 rounded-xl border border-border bg-background p-4 text-sm">
        <div className="flex items-center gap-2">
          <span className="relative flex size-2">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-ok opacity-60 motion-reduce:hidden" />
            <span className="relative inline-flex size-2 rounded-full bg-ok" />
          </span>
          <b>박선생님</b>
          <span className="text-muted-foreground">이 보는 중</span>
        </div>
        <div className="flex items-center gap-2 text-muted-foreground">
          <Eye className="size-4" /> 문서, 채팅, 자료실, 기여도 보고서
        </div>
        <div className="flex items-center gap-2 text-muted-foreground">
          <Lock className="size-4" /> 쓰기, 댓글, AI 부탁은 막혀 있어요
        </div>
      </div>
    </Card>
  );
}

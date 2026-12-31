"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { box } from "@/lib/box";
import Sheet from "./Sheet";
import { addedIn, partsOf } from "@/lib/added";
import { lostNumbers, placeDraft, type Where } from "@/lib/draft";
import { AIS, isBlank, JOBS, lengths, LOCAL_AI, RECORDS, requestOf, type Job } from "@/lib/request";
import HideList, { useHidden } from "./HideList";
import { unhide, type Person } from "@/lib/hide";
import { canWrite, draft, loadWriter, whyFailed, WRITER_SIZE } from "@/lib/writer";

/** 서버에 넣어 달라고 보내는 것 (app/api/docs/[docId]/draft) */
export type ToPut = { text: string; via: string; job: Job | ""; more: string; where?: Where };
type Saved = { via: string; job: Job; more: string; went: boolean };

const SITES: Record<string, string> = {
  챗GPT: "https://chatgpt.com/",
  제미나이: "https://gemini.google.com/app",
  뤼튼: "https://wrtn.ai/",
  클로드: "https://claude.ai/new",
  퍼플렉시티: "https://www.perplexity.ai/",
  코파일럿: "https://copilot.microsoft.com/",
};

/** 새 창이 뜨기 전에 끝나야 해서, 기다리지 않는 옛날 방식으로 먼저 복사한다 */
function copy(text: string) {
  const box = document.createElement("textarea");
  box.value = text;
  (document.querySelector("dialog[open]") ?? document.body).append(box);
  box.select();
  if (!document.execCommand("copy")) void navigator.clipboard?.writeText(text);
  box.remove();
}

/**
 * 쓰던 AI와 주고받는 창. 부탁글을 복사해 가고, 받아 온 글을 붙여 넣는다.
 * AI를 부르는 것은 학생이고, 여기서는 부탁글을 만들고 받은 글을 살펴보기만 한다 (서버도 AI도 안 쓴다).
 */
export default function OtherAi({ docId, title, kind, text, bytes, rubric = [], names = [], got, start, onPut, onAsk, onClose }: {
  docId: number;
  title: string;
  kind: string;
  text: string; // 지금 글
  bytes: number; // 생기부 한도
  rubric?: string[]; // 채점 기준표의 기준들
  names?: Person[]; // 내 이름과 모둠 사람들: 보내기 전에 학생A, 학생B 로 가린다
  got: boolean; // 받은 글 넣기부터 열기
  start: string; // 글에 그냥 붙여 넣었던 것
  onPut: (d: ToPut) => Promise<string>; // 못 넣었으면 까닭
  onAsk: () => void; // 한 문제씩 답하기로
  onClose: () => void;
}) {
  const store = `geuljari-other:${docId}`;
  const [job, setJob] = useState<Job>("draft");
  const [more, setMore] = useState("");
  const [chars, setChars] = useState(0);
  const [via, setVia] = useState(AIS[0]);
  const [went, setWent] = useState(false); // 부탁글을 가져갔는지
  const [step, setStep] = useState(got ? 1 : 0); // 0: 부탁글 가져가기, 1: 받은 글 넣기
  const [raw, setRaw] = useState(start);
  const [where, setWhere] = useState<Where>();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [share, setShare] = useState(false);
  const [here, setHere] = useState<"" | "ask" | "load" | "write">(""); // 이 기기 AI: 받을지 묻기, 받는 중, 쓰는 중
  const [load, setLoad] = useState(0); // 받은 만큼 (0~1)
  const stop = useRef<AbortController | null>(null);

  // 휴대폰은 다른 앱에 다녀오면 화면을 새로 열기도 한다. 하던 부탁을 기억해 둔다
  useEffect(() => {
    setShare(!!navigator.share && matchMedia("(pointer: coarse)").matches);
    try {
      const s = JSON.parse(box().getItem(store) ?? "null") as Saved | null;
      if (!s) return;
      setVia(s.via);
      setJob(s.job);
      setMore(s.more);
      setWent(s.went);
      if (s.went) setStep(1);
    } catch {}
  }, [store]);
  const keep = (x: Partial<Saved>) => box().setItem(store, JSON.stringify({ via, job, more, went, ...x }));

  // 보내기 전에 이름, 학번, 전화, 학교를 가린다 (lib/hide.ts). 부탁글 틀은 건드리지 않게 학생이 쓴 조각만
  const hid = useHidden([title, more, text, ...rubric], names);
  const [hTitle, hMore, hText, ...hRubric] = hid.parts;
  const named = hid.hides.filter((h) => h.kind === "이름" && h.as.startsWith("학생") && !hid.off.has(h.key)).map((h) => h.as);
  const request =
    requestOf({ job, kind, title: hTitle, text: hText, more: hMore, bytes, chars, rubric: hRubric }) +
    (named.length ? `\n\n(${named.join(", ")}는 가린 이름이야. 그대로 써 줘.)` : "");
  const back = (t: string) => unhide(t, hid.hides, hid.off); // 받은 글의 학생A 를 진짜 이름으로
  const none = !more.trim() && isBlank(text);
  /** 부탁글을 가져갔다. 돌아오면 바로 받은 글을 넣을 수 있게 */
  function took(ai: string, say: string) {
    setVia(ai);
    setWent(true);
    setStep(1);
    keep({ via: ai, went: true });
    setMsg(say);
  }
  function take(ai: string) {
    copy(request);
    took(ai, `부탁글을 복사했어요. ${ai}에 붙여 넣고, 써 준 글을 통째로 복사해 오세요.`);
  }

  /** 이 기기 AI로 칸마다 쓴다 (lib/writer.ts). 쓰는 글이 받은 글 칸에 바로 보이고, 넣는 길은 쓰던 AI와 같다 */
  async function writeHere(sure = false) {
    setMsg("");
    const can = await canWrite().catch(() => ({ ok: false as const, why: "이 기기에서 글 쓰는 AI를 못 돌려요." }));
    if (!can.ok) return setMsg(can.why);
    if (!can.kept && !sure) return setHere("ask"); // 처음이면 큰 파일을 받을지 먼저 묻는다
    try {
      setHere("load");
      await loadWriter(can.model, setLoad);
      setHere("write");
      setVia(LOCAL_AI);
      setWhere(undefined);
      setRaw("");
      setStep(1);
      stop.current = new AbortController();
      setMsg("글자리 AI가 쓰는 중이에요.");
      const style = RECORDS.includes(kind) ? "eum" : "da";
      const out = await draft(text, style, (t, at, of) => (setRaw(t), setMsg(`글자리 AI가 쓰는 중이에요 (${at}/${of}칸)`)), stop.current.signal);
      setMsg(
        stop.current.signal.aborted
          ? "여기까지 썼어요. 못 쓴 칸은 메모 그대로예요. 읽어 보고 넣을 곳을 고르세요."
          : !out.of
            ? "다듬을 메모가 없어요. 칸마다 메모를 적고 다시 눌러 주세요."
            : `다 썼어요. 메모 ${out.of}문장 가운데 ${out.ai}문장을 AI가 다듬었고, 뜻이 바뀔 만한 문장은 말끝만 고쳤어요. 읽어 보고 넣을 곳을 고르세요.`,
      );
    } catch (e) {
      setMsg(whyFailed(e));
    } finally {
      setHere("");
    }
  }

  const late = useDeferredValue(raw);
  const look = useMemo(() => {
    if (late.trim().length < 2) return null;
    const p = placeDraft(text, back(late), where);
    return { ...p, added: addedIn(`${text}\n${more}`, p.text), lost: lostNumbers(text, p.text) };
  }, [late, where, text, more, hid.hides, hid.off]);
  const spot = look && typeof look.where === "number" ? look.where : -1;
  const ways: [Where, string][] = look
    ? [...(look.can ? [["split", "칸마다 나눠 넣기"] as [Where, string]] : []), ["all", "글 전체를 바꾸기"], ["end", "글 뒤에 붙이기"], ...(look.heads.length ? [[Math.max(0, spot), "한 칸에만 넣기"] as [Where, string]] : [])]
    : [];

  async function put() {
    setBusy(true);
    setMsg("넣는 중…");
    const error = await onPut({ text: back(raw), via, job: went ? job : "", more, where: look!.where });
    if (error) {
      setMsg(error);
      setBusy(false);
    } else box().removeItem(store);
  }

  return (
    <Sheet title="쓰던 AI로 쓰기" onClose={onClose}>
      <div className="seg" role="tablist" aria-label="할 일">
        {["부탁글 가져가기", "받은 글 넣기"].map((label, i) => (
          <button key={label} type="button" role="tab" aria-selected={step === i} onClick={() => setStep(i)}>
            {i + 1}. {label}
          </button>
        ))}
      </div>
      {step === 0 ? (
        <>
          <div className="seg" role="radiogroup" aria-label="무엇을 부탁할까요">
            {JOBS.map((j) => (
              <button key={j.id} type="button" role="radio" aria-checked={job === j.id} onClick={() => (setJob(j.id), keep({ job: j.id }))}>
                {j.label}
              </button>
            ))}
          </div>
          <p className="muted">{JOBS.find((j) => j.id === job)!.say}</p>
          {job === "draft" && none && (
            <p className="banner">
              적은 재료가 없어요. <button type="button" className="btn-sm" onClick={onAsk}>질문에 답하면서 재료 적기</button>
            </p>
          )}
          <label>
            {job === "draft" ? "더 넣을 재료나 부탁" : "더 부탁할 것"}
            <textarea
              rows={3}
              value={more}
              maxLength={3000}
              placeholder={job === "draft" ? "생각나는 대로" : "더 부탁할 것"}
              onChange={(e) => (setMore(e.target.value), keep({ more: e.target.value }))}
            />
          </label>
          {job !== "polish" && (
            <label>
              전체 글자 수 (정해져 있으면)
              <input type="number" inputMode="numeric" min={0} step={100} value={chars || ""} onChange={(e) => setChars(Number(e.target.value))} />
            </label>
          )}
          {job === "fit" && lengths(text, bytes).map((l) => <small key={l}>{l}</small>)}
          {job !== "fit" && <div className="here-write">
            {here === "ask" ? (
              <p>
                글 쓰는 AI({WRITER_SIZE})를 한 번 받아요. 와이파이에서 받으세요. 글은 이 기기 밖으로 나가지 않아요.{" "}
                <button type="button" className="btn-primary" onClick={() => writeHere(true)}>받고 쓰기</button>
              </p>
            ) : here === "load" ? (
              <p role="status">
                글 쓰는 AI 받는 중 <progress value={load} max={1} /> {Math.round(load * 100)}%
              </p>
            ) : (
              <button type="button" className="btn-primary" disabled={here === "write"} onClick={() => writeHere()}>이 기기 AI로 쓰기</button>
            )}
            <small>틀릴 수 있으니 꼭 읽어 보세요</small>
          </div>}
          <p className="ui-meta">쓰던 AI에 부탁글 복사</p>
          <HideList hides={hid.hides} off={hid.off} flip={hid.flip} />
          <div className="row">
            {AIS.map((a) =>
              SITES[a] ? (
                <a key={a} className="btn btn-sm" href={SITES[a]} target="_blank" rel="noreferrer" onClick={() => take(a)}>
                  {a}
                </a>
              ) : (
                <button key={a} type="button" className="btn-sm" onClick={() => take(a)}>
                  복사만 하기
                </button>
              ),
            )}
            {share && (
              <button type="button" className="btn-sm" onClick={() => navigator.share({ text: request }).then(() => took(via, "써 준 글을 통째로 복사해 오세요."), () => {})}>
                앱으로 보내기
              </button>
            )}
          </div>
          <details>
            <summary>부탁글 보기</summary>
            <textarea readOnly rows={8} aria-label="부탁글" value={request} />
          </details>
        </>
      ) : (
        <>
          <label>
            글을 써 준 AI
            <select value={via} onChange={(e) => (setVia(e.target.value), keep({ via: e.target.value }))}>
              {[LOCAL_AI, ...AIS].map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
          </label>
          <textarea
            rows={6}
            aria-label="받은 글"
            value={raw}
            placeholder="받은 글 붙여 넣기"
            onChange={(e) => (setRaw(e.target.value), setWhere(undefined))}
          />
          {!raw && (
            <button
              type="button"
              className="btn-sm"
              onClick={() => navigator.clipboard.readText().then((t) => setRaw(t), () => setMsg("여기를 길게 눌러서 직접 붙여 넣어 주세요."))}
            >
              복사한 글 붙여 넣기
            </button>
          )}
          {look && !look.edits.length && <p role="alert">넣을 글을 찾지 못했어요. AI가 써 준 글을 통째로 붙여 넣어 주세요.</p>}
          {look && look.edits.length > 0 && (
            <>
              <div className="seg" role="radiogroup" aria-label="어디에 넣을까요">
                {ways.map(([w, label]) => (
                  <button key={label} type="button" role="radio" aria-checked={typeof w === "number" ? spot >= 0 : look.where === w} onClick={() => setWhere(w)}>
                    {label}
                  </button>
                ))}
              </div>
              {spot >= 0 && (
                <select aria-label="넣을 칸" value={spot} onChange={(e) => setWhere(Number(e.target.value))}>
                  {look.heads.map((h, i) => (
                    <option key={i} value={i}>
                      {h}
                    </option>
                  ))}
                </select>
              )}
              {look.where === "split" && <p>{look.heads.length}칸 가운데 {look.got.length}칸에 들어가요. 나머지는 지금 글 그대로예요.</p>}
              {look.where === "all" && text.trim() && <p>지금 글은 버전 기록에 남아요.</p>}
              {look.added.length > 0 && (
                <p>
                  AI가 보탠 것 {look.added.length}개: <b>{look.added.map((a) => partsOf(a)[1]).join(", ")}</b>
                  <br />
                  진짜인지 하나씩 물어볼게요.
                </p>
              )}
              {look.lost.length > 0 && <p role="alert">없어지는 숫자: {look.lost.join(", ")}</p>}
            </>
          )}
        </>
      )}
      <div className="row sheet-foot">
        <span role="status">{msg}</span>
        <span className="spacer" />
        {here === "write" && (
          <button type="button" className="btn-sm" onClick={() => stop.current?.abort()}>
            그만 쓰기
          </button>
        )}
        {step === 1 && (
          <button type="button" className="btn-primary" disabled={busy || here === "write" || !look?.edits.length} onClick={put}>
            글에 넣기
          </button>
        )}
      </div>
    </Sheet>
  );
}

"use client";

import Link from "next/link";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import A4 from "./A4";
import CopyButton from "./CopyButton";
import OutputBar from "./OutputBar";
import { chartHeight } from "@/lib/chartDraw";
import { later } from "@/lib/later";
import { flowOf, looksOf, pagesOf, roughly } from "@/lib/pages";
import { paperOf, sectionText, type Cover } from "@/lib/paper";
import type { FileKind } from "@/lib/paperFiles";
import { fileName, saveFile } from "@/lib/saveFile";
import { useDocText } from "@/lib/useDocText";
import { skippedOn, spellFixes } from "@/lib/spell";
import { usePics } from "@/lib/usePics";

const FILES: [FileKind, string][] = [["hwpx", "한글 파일"], ["docx", "워드 파일"], ["pdf", "PDF"]];

/** 완성본: 문서 글을 내는 모양 그대로 보여 주고 파일로 준다 */
export default function PaperView({ docId, teamId, title, kind, state, start, ai, readOnly, extra }: {
  docId: number;
  teamId: number;
  title: string;
  kind: string;
  state: string;
  start: Cover;
  ai: { uses: string[]; own: string[] };
  readOnly: boolean;
  extra?: React.ReactNode; // 위 줄에 더 놓을 것 (제출함)
}) {
  const text = useDeferredValue(useDocText(docId, teamId, state));
  const [cover, setCover] = useState(start);
  const [busy, setBusy] = useState<FileKind | "">("");
  const [msg, setMsg] = useState("");
  const [wide, setWide] = useState(false); // 넓은 화면에서는 펴 둔다
  const set = (x: Partial<Cover>) => setCover((c) => ({ ...c, ...x }));
  useEffect(() => setWide(matchMedia("(min-width: 981px)").matches), []);

  const saved = useRef(start);
  useEffect(() => {
    if (readOnly || cover === saved.current) return;
    const t = setTimeout(async () => {
      saved.current = cover;
      const res = await fetch(`/api/docs/${docId}/cover`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cover) }).catch(() => null);
      if (!res?.ok) setMsg("바꾼 것을 저장하지 못했어요. 인터넷을 확인해 주세요.");
    }, 500);
    return () => clearTimeout(t);
  }, [cover, docId, readOnly]);

  const paper = useMemo(() => {
    const other = cover.otherAi.trim();
    const lines = [...ai.uses, ...(other ? [`글자리 밖에서 쓴 AI: ${other}`] : []), ...(ai.uses.length || other ? ai.own : [])];
    return paperOf(text ?? "", { kind, title, cover, ai: lines.join("\n") });
  }, [text, kind, title, cover, ai]);
  const blocks = useMemo(() => paper.sections.flatMap((s) => s.blocks), [paper]);
  const pics = usePics(blocks, docId);
  const looks = useMemo(() => looksOf(cover), [cover]);
  const dotum = cover.font === "dotum";
  const pages = useMemo(() => {
    const flow = flowOf(paper, cover, (b) => {
      const l = pics.of(b);
      if (l === undefined) return b.t === "chart" ? { w: 560, h: chartHeight(b.data, b.kind) } : { w: 4, h: 3 };
      return l?.pic;
    });
    return pagesOf(flow, looks, roughly(dotum));
  }, [paper, cover, looks, dotum, pics]);
  const url = useMemo(() => (b: (typeof blocks)[number]) => pics.of(b)?.url, [pics]);
  const lost = [...new Set(blocks.flatMap((b) => (b.t === "photo" && pics.of(b) === null ? [b.name] : [])))];
  const [skip, setSkip] = useState<Set<string>>(new Set());
  useEffect(() => setSkip(skippedOn(docId)), [docId]);
  const fixes = useMemo(() => (readOnly ? 0 : spellFixes(text ?? "", skip).length), [text, skip, readOnly]); // 내기 전 점검 (lib/spell.ts)

  async function make(f: FileKind) {
    setBusy(f);
    setMsg("");
    try {
      const { makeFile } = await later(import("@/lib/paperFiles"));
      const name = fileName(cover.file || paper.title, f);
      await saveFile(await makeFile(f, paper, cover, pics.of), name);
      setMsg(`"${name}" 저장했어요.`);
    } catch (e) {
      setMsg(e instanceof Error && /[가-힣]/.test(e.message) ? e.message : "파일을 만들지 못했어요. 다시 해 주세요.");
    }
    setBusy("");
  }

  const field = (k: "title" | "sub" | "subject" | "team" | "teacher" | "date" | "file", label: string, hint = "") => (
    <label>
      {label}
      <input value={cover[k]} onChange={(e) => set({ [k]: e.target.value })} placeholder={hint} disabled={readOnly} />
    </label>
  );
  const pick = <K extends "look" | "font" | "size">(k: K, label: string, list: [Cover[K], string][]) => (
    <div>
      <p className="desk-label">{label}</p>
      <div className="seg" role="radiogroup" aria-label={label}>
        {list.map(([v, name]) => (
          <button key={String(v)} type="button" role="radio" aria-checked={cover[k] === v} disabled={readOnly} onClick={() => set({ [k]: v })}>
            {name}
          </button>
        ))}
      </div>
    </div>
  );
  const tick = (k: "formal" | "numbers" | "ai", label: string) => (
    <label className="tick">
      <input type="checkbox" checked={cover[k]} disabled={readOnly} onChange={(e) => set({ [k]: e.target.checked })} />
      <span>{label}</span>
    </label>
  );

  const ready = text !== null && blocks.length > 0;
  return (
    <>
      <OutputBar back={`/docs/${docId}`} backLabel={title} title="완성본">
        {extra}
        {ready && (
          <div className="desk-files">
            {FILES.map(([f, name], i) => (
              <button key={f} type="button" className={i ? undefined : "btn-primary"} disabled={!!busy || !pics.ready} onClick={() => make(f)}>
                {busy === f ? "만드는 중…" : name}
              </button>
            ))}
          </div>
        )}
      </OutputBar>
      <div className="ui-page is-wide">
        {text === null ? (
          <p className="ui-empty">글을 여는 중…</p>
        ) : !ready ? (
          <section className="ui-sheet ui-empty">
            <p>아직 쓴 글이 없어요.</p>
            <Link href={`/docs/${docId}`} className="btn btn-primary">
              보고서 쓰러 가기
            </Link>
          </section>
        ) : (
          <div className="desk">
            <aside>
              <section className="ui-sheet">
                <div className="ui-sheet-head">
                  <h2>
                    A4 {pages.filter((p) => p.no).length}쪽{pages[0].no ? "" : "과 표지"}
                  </h2>
                </div>
                {(msg || !pics.ready) && (
                  <p role="status" className="ui-meta">
                    {msg || "사진과 그래프를 여는 중…"}
                  </p>
                )}
                {paper.empty.length > 0 && (
                  <p className="ui-meta">
                    비어 있어서 뺀 칸: {paper.empty.join(", ")} <Link href={`/docs/${docId}`}>채우기</Link>
                  </p>
                )}
                {fixes > 0 && (
                  <p className="ui-meta">
                    맞춤법 고칠 곳 {fixes} <Link href={`/docs/${docId}#spell`}>고치기</Link>
                  </p>
                )}
                {paper.hidden.length > 0 && <p className="ui-meta">뺀 메모 칸: {paper.hidden.join(", ")}</p>}
                {lost.length > 0 && <p className="ui-meta">자료실에서 못 찾은 사진: {lost.join(", ")}</p>}
              </section>

              <details className="ui-sheet desk-fold" open={wide}>
                <summary>
                  제목, 이름, 글꼴 <ChevronDown size={18} aria-hidden />
                </summary>
                <div className="desk-form">
                  {pick("look", "제목", [["top", "첫 장 위에"], ["page", "표지 따로"], ["none", "없이"]])}
                  {cover.look !== "none" && (
                    <>
                      {field("title", "제목", paper.title)}
                      {field("sub", "부제")}
                      <div className="desk-two">
                        {field("subject", "과목", "예: 통합과학")}
                        {field("team", "모둠")}
                      </div>
                      <label>
                        학번과 이름
                        <textarea rows={Math.min(8, Math.max(2, cover.who.split("\n").length))} value={cover.who} onChange={(e) => set({ who: e.target.value })} placeholder="20315 김글자" disabled={readOnly} />
                      </label>
                      <div className="desk-two">
                        {field("teacher", "선생님")}
                        {field("date", "날짜")}
                      </div>
                    </>
                  )}
                  {pick("font", "글꼴", [["batang", "바탕"], ["dotum", "돋움"]])}
                  {pick("size", "글자 크기", [[10, "10"], [11, "11"], [12, "12"]])}
                  {tick("formal", "칸 이름을 보고서 말로 바꾸기 (결과는 탐구 결과로)")}
                  {tick("numbers", "제목에 번호 붙이기")}
                  {tick("ai", "AI 활용 내역 넣기")}
                  {cover.ai && (
                    <label>
                      글자리 밖에서 쓴 AI
                      <input value={cover.otherAi} onChange={(e) => set({ otherAi: e.target.value })} placeholder="예: 챗GPT로 초안을 씀" disabled={readOnly} />
                    </label>
                  )}
                  {field("file", "파일 이름", paper.title)}
                </div>
              </details>

              <details className="ui-sheet desk-fold" open={wide}>
                <summary>
                  칸마다 복사 <ChevronDown size={18} aria-hidden />
                </summary>
                <ul className="ui-list desk-copy">
                  {paper.sections.map((s, i) => {
                    const t = sectionText(s);
                    return (
                      <li key={i} className="ui-row">
                        <span className="ui-row-main">
                          <span className="ui-row-title">{s.title || "맨 앞"}</span>
                          <span className="ui-row-meta">{t.length.toLocaleString()}자</span>
                        </span>
                        <CopyButton text={t} />
                      </li>
                    );
                  })}
                  <li className="ui-row">
                    <span className="ui-row-main">
                      <span className="ui-row-title">전체</span>
                    </span>
                    <CopyButton text={paper.sections.map((s) => (s.title ? `${s.title}\n` : "") + sectionText(s)).join("\n\n")} />
                  </li>
                </ul>
              </details>
            </aside>
            <A4 pages={pages} looks={looks} dotum={dotum} url={url} />
          </div>
        )}
      </div>
    </>
  );
}

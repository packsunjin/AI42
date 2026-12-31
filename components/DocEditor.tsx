"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { lazyView, nothing } from "./Later";
import { BookMarked, Bot, FlaskConical, ImageIcon, ListChecks, MessageSquare, PanelRightClose, PanelRightOpen, Pencil, Table2, TriangleAlert, X } from "lucide-react";
import { filledOf, headingLines, ownersOf, sections } from "@/lib/docView";
import { againIn, applyEdits, editsFor, findGaps, fromBack, ruleOf, spaced, uniqueEdit, writeHint, type Edit, type Extra, type Gap } from "@/lib/gaps";
import GapPanel, { type Filled } from "./GapPanel";
import type { ToPut } from "./OtherAi";
import { blocksOf, photoUrl, type Block } from "@/lib/blocks";
import { pastedRows } from "@/lib/pasteTable";
import { toneOf } from "@/lib/tone";
import { memberColor } from "./Avatar";
import { guideKey } from "@/lib/formFit";
import * as Y from "yjs";
import { fromB64, toB64 } from "@/lib/b64";
import { diff, shiftPos } from "@/lib/textDiff";
import Comments from "./Comments";
import Suggestions from "./Suggestions";
import { editsOf } from "@/lib/spellEdits";
import { parseRubric, rubricNeeds } from "@/lib/rubric";
import Presence from "./Presence";
import { listen, streamUrl } from "@/lib/stream";
import { copyKey, readCopy, writeCopy } from "@/lib/docCopy";
import { missing, ownPart } from "@/lib/docSync";
import { checkRecord, countText, type Flag } from "@/lib/neis";
import { criteriaExtras } from "@/lib/criteria";
import { genWith, loadModel, type Model } from "@/lib/criteriaModel";
import CriteriaSummary from "@/components/CriteriaSummary";
import RecordCheck from "@/components/RecordCheck";
import { BYTE_PRESETS, KINDS, kindOf } from "@/lib/templates";
import { renameDoc, setDocKind } from "@/app/actions";
import { toast } from "./Toast";
import { isBlank } from "@/lib/docView";
import SectionClaim, { useSectionClaim } from "./SectionClaim"; // 같이 쓰기 (A)
import { whenIdle } from "@/lib/idle";

type Tab = "gaps" | "talk" | "check" | "origin" | "space" | "ai" | "lab" | "team";
/** 알림·완성본에서 주소 끝 #id 로 오면 그 묶음이 든 탭을 연다 */
const HASH_TAB: Record<string, Tab> = { "#comments": "talk", "#suggestions": "talk", "#spell": "check", "#rubric": "check", "#sources": "check" };
const WIDE = "(min-width: 981px)";

/** 글에 그대로 붙여 넣은 긴 글. old: 그 자리에 있던 글 */
type Pasted = { text: string; old: string };
const OPENING = "여는 중…";

/** 화면이 준비되기 전에 누른 자리. React가 이어받으면서 커서를 맨 앞으로 보내기 때문에, 그 전에 읽어 둔다 */
function tapped(): [number, number] | null {
  if (typeof document === "undefined") return null; // 서버에는 화면이 없다
  const t = document.activeElement;
  return t instanceof HTMLTextAreaElement && t.matches(".ink textarea") ? [t.selectionStart, t.selectionEnd] : null;
}

// 처음 열 때는 안 쓰는 창: 쓸 때 받는다. 브라우저가 한가할 때 미리 받아 두어서 누르면 바로 열리고, 인터넷이 끊겨도 열린다
// 처음 보이는 칸(빈 곳 찾기)이 아닌 옆 칸들은 문서가 뜬 다음에 받는다 (느린 폰에서 글 칸을 먼저)
const KeywordMap = lazyView(() => import("./KeywordMap"), nothing);
const AiPanel = lazyView(() => import("./AiPanel"), nothing);
const Rubric = lazyView(() => import("./Rubric"), nothing);
const Spell = lazyView(() => import("./Spell"), nothing);
const SourceCheck = lazyView(() => import("./SourceCheck"), nothing);
const LabLog = lazyView(() => import("./LabLog"), nothing);
const TableDialog = lazyView(() => import("./TableDialog"));
const PhotoDialog = lazyView(() => import("./PhotoDialog"));
const OtherAi = lazyView(() => import("./OtherAi"));
const CiteDialog = lazyView(() => import("./CiteDialog"));
const OriginNote = lazyView(() => import("./OriginNote"), nothing); // 근거 탭을 열 때

/**
 * 여러 명이 동시에 쓰는 문서. 글은 Yjs(Y.Text)로 합치고, 화면은 평범한 textarea.
 * - 내가 쓴 것: textarea → Y.Text → 서버로 POST
 * - 남이 쓴 것: 서버(SSE) → Y.Text → textarea (내 커서 위치 유지)
 * - 한글 조합 중에는 내 글도 남의 편집도 반영하지 않고, 조합이 끝나면 한꺼번에 반영한다.
 * - 쓴 글은 이 기기에도 남겨 두고(lib/docCopy.ts), 연결될 때마다 서버에 없는 글이 있으면 다시 보낸다.
 */
export default function DocEditor({
  docId,
  teamId,
  title,
  created,
  initialState,
  text: first,
  meId,
  kind: openedAs,
  serverAi = false,
  career = "",
  readOnly = false,
  meName = "나",
  crew = [],
  teachers = [],
  schools = [],
  alone = false,
  blank = false,
  rubric: rubricAt = "",
  guide = {},
  due = null,
  head,
  actions,
}: {
  docId: number;
  teamId: number;
  title: string;
  created: string; // 문서를 만든 때 (이 기기에 남긴 사본이 같은 문서 것인지 본다)
  initialState: string;
  text: string; // 열 때의 글. 화면이 준비되기 전에도 보이게
  meId: number;
  kind: string;
  serverAi?: boolean; // 모둠 패스 + 운영자 키: API 키 없이 AI
  career?: string; // 키워드 우주의 진로 별
  readOnly?: boolean; // 선생님: 실시간으로 보기만 한다
  meName?: string;
  crew?: string[]; // 모둠원 이름들: 키워드 별로 안 띄운다
  teachers?: string[]; // 이 모둠 선생님 이름: 다른 AI에 보낼 때 "선생님"으로 가린다
  schools?: string[]; // 우리 학교 이름 (수업, 설정): 다른 AI에 보낼 때 [학교]로 가린다 (줄임 꼴까지)
  alone?: boolean; // 모둠에 나 혼자
  blank?: boolean; // 열었을 때 아직 아무것도 안 쓴 문서
  rubric?: string; // 붙여 넣은 채점 기준표 (lib/rubric.ts)
  guide?: Record<string, string>; // 받은 양식의 칸마다 안내 (lib/formFit.ts). 빈 칸에 흐리게
  due?: string | null; // 내는 날
  head?: React.ReactNode; // 위 줄 왼쪽: 뒤로, 제목 (문서 화면이 서버에서 그린다)
  actions?: React.ReactNode; // 위 줄 오른쪽: 다른 화면, ⋯
}) {
  const ta = useRef<HTMLTextAreaElement>(null);
  const claim = useSectionClaim({ docId, meId, readOnly, ta }); // 같이 쓰기 (A): 칸마다 있는 사람, 맡은 칸, 남의 칸 고치기 전에 묻기
  const [early] = useState(tapped);
  const [status, setStatus] = useState(OPENING);
  const ready = status !== OPENING; // 그 전에 친 글자는 저장되지 않으므로 막아 둔다
  const [stop, setStop] = useState<"" | "login" | "gone">(""); // 더 저장할 수 없는 까닭
  const [count, setCount] = useState({ chars: 0, noSpace: 0, bytes: 0 });
  const [kind, setKind] = useState(openedAs); // 자유 문서에서 "칸 넣기"로 양식을 고르면 바뀐다
  const [pick, setPick] = useState("report");
  const place = ["setuk", "autonomy", "club", "career", "behavior"].indexOf(kind === "selfeval" ? "setuk" : kindOf(kind).id);
  const record = place >= 0; // 생기부에 옮겨 적는 글: 글자 수 한도가 있고 표나 사진은 못 넣는다
  const labOn = !record && ["experiment", "inquiry", "report", "free"].includes(kind); // 실험 일지 탭
  const [preset, setPreset] = useState(record ? place : BYTE_PRESETS.length - 1);
  const limit = BYTE_PRESETS[preset].bytes;
  const [flags, setFlags] = useState<Flag[]>([]);
  const [plain, setPlain] = useState("");
  const [space, setSpace] = useState(false);
  const [showFlags, setShowFlags] = useState(false);
  const [quote, setQuote] = useState("");
  const [commentsVersion, setCommentsVersion] = useState(0);
  const [suggestionsVersion, setSuggestionsVersion] = useState(0);
  // 화면에 그릴 글과 글자마다 쓴 사람 (Yjs 편집기 번호)
  const [view, setView] = useState<{ value: string; clients: number[]; me: number }>({ value: first, clients: [], me: 0 });
  const [who, setWho] = useState(false);
  const [authors, setAuthors] = useState<{ clients: Record<string, number>; people: Record<string, string> }>({
    clients: {},
    people: {},
  });
  // 빈 곳 찾기 (lib/gaps.ts). kept: 모둠에서 "이대로 두기" 한 것. 문서와 같이 저장돼서 모두에게 같다
  const [calm, setCalm] = useState(first); // 빈 곳은 열 때의 글로 먼저 센다
  const [kept, setKept] = useState<ReadonlySet<string>>(new Set());
  const [extra, setExtra] = useState<Extra[]>([]);
  const [crit, setCrit] = useState<Model | null>(null); // 평가요소 모델: 못 받으면 규칙만
  useEffect(() => whenIdle(() => loadModel().then(setCrit), 2000), []); // 누를 때만 쓴다. 처음 여는 길을 막지 않게 한가할 때 받는다
  // 평가요소로 묻기: 빈 곳 질문에 더한다 (같은 질문은 빼고)
  const askCriteria = () => {
    const more = criteriaExtras(ta.current?.value ?? "", record ? "record" : "report", 6, crit ? genWith(crit) : undefined);
    setExtra((e) => [...e, ...more.filter((x) => !e.some((y) => y.quote === x.quote && y.ask === x.ask))]);
    show("gaps");
  };
  const [gapsOpen, setGapsOpen] = useState(false);
  const [gapOn, setGapOn] = useState("");
  const [one, setOne] = useState(false); // 한 문제씩
  // 다른 AI에게 받은 글 (lib/draft.ts). added: 받은 글에만 있어서 학생에게 물을 것. 문서와 같이 저장된다
  const [added, setAdded] = useState<string[]>([]);
  const [pasted, setPasted] = useState<Pasted | null>(null); // 방금 글에 길게 붙여 넣은 것
  const [other, setOther] = useState<{ got?: boolean; pasted?: Pasted } | null>(null); // 쓰던 AI 창
  const [put, setPut] = useState<{ id: number; say: string } | null>(null); // 방금 넣은 받은 글
  const [start, setStart] = useState(blank && !readOnly); // 어떻게 시작할지 묻기
  // 옆 칸 탭. 넓은 화면에서는 늘 보이고, 폰에서는 sheet 가 참일 때 아래에서 올라온다
  const [tab, setTab] = useState<Tab>(readOnly ? "talk" : "gaps");
  const [sheet, setSheet] = useState(false);
  // 숨은 탭 안의 창은 그 탭을 처음 열 때 그린다. 우주 말고는 글을 칠 수 있게 된 뒤 한가할 때도 (느린 폰에서 문서를 빨리 열려고)
  const [seen, setSeen] = useState<Set<Tab>>(() => new Set([tab]));
  useEffect(() => setSeen((s) => (s.has(tab) ? s : new Set(s).add(tab))), [tab]);
  const [late, setLate] = useState(false);
  const drawn = (t: Tab) => late || seen.has(t);
  // 넓은 화면에서 옆 칸 접기. 이 기기에 남긴다 (Ctrl+\)
  const [fold, setFold_] = useState(false);
  // 접고 펼 때만 이 기기에 남긴다. html[data-doc-side] 는 app/layout.tsx 가 그리기 전에 넣은 것과 같게 맞춘다
  const setFold = (f: boolean) => {
    setFold_(f);
    try {
      if (f) localStorage.setItem("doc-side", "0");
      else localStorage.removeItem("doc-side");
    } catch {}
    if (f) document.documentElement.dataset.docSide = "0";
    else delete document.documentElement.dataset.docSide;
  };
  const opener = useRef<Element | null>(null); // 폰에서 옆 칸을 닫으면 눌렀던 단추로 돌아간다
  const show = (t: Tab) => {
    if (!sheet) opener.current = document.activeElement;
    setTab(t);
    setSheet(true);
    if (fold && window.matchMedia(WIDE).matches) setFold(false);
  };
  // 한가할 때 옆 칸 창을 미리 붙인다. 인터넷이 끊겼으면 받을 수 없으니 다시 이어질 때까지 기다린다
  useEffect(() => {
    if (!ready) return;
    if (navigator.onLine) return whenIdle(() => setLate(true), 1500);
    const on = () => setLate(true);
    window.addEventListener("online", on, { once: true });
    return () => window.removeEventListener("online", on);
  }, [ready]);
  const closeSide = () => {
    setSheet(false);
    if (window.matchMedia(WIDE).matches) setFold(true);
    else (opener.current as HTMLElement | null)?.focus?.();
  };
  useEffect(() => {
    try {
      setFold_(localStorage.getItem("doc-side") === "0");
    } catch {}
  }, []);
  // 옆 칸 너비 (넓은 화면, 왼쪽 가장자리를 끌어서). 이 기기에 남기고, app/layout.tsx 가 그리기 전에 --doc-side-w 로 넣는다
  const [sideW, setSideW] = useState(360);
  useEffect(() => {
    try {
      const w = Number(localStorage.getItem("doc-side-w"));
      if (w) setSideW(Math.min(520, Math.max(260, w)));
    } catch {}
  }, []);
  // ── 폰 키보드 (W) ── 키보드가 올라오면 html[data-kbd] 와 --kb(키보드가 가린 높이, 아이폰)를 넣는다 (CSS: app/styles/editor.css 폰 키보드).
  // 쓰는 줄이 위 줄과 키보드 사이에 보이게 굴린다. 안드로이드는 화면이 줄어서 --kb 는 0, 줄어든 만큼으로 키보드를 안다
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const root = document.documentElement;
    let base = window.innerHeight;
    let raf = 0;
    const typing = (el: Element | null) =>
      !!el && (el.tagName === "TEXTAREA" || (el as HTMLElement).isContentEditable || (el.tagName === "INPUT" && !/^(checkbox|radio|button|submit|file|range|color)$/.test((el as HTMLInputElement).type)));
    const caret = () => {
      const t = ta.current;
      if (!t || document.activeElement !== t) return;
      const line = t.value.slice(0, t.selectionEnd).split("\n").length - 1;
      const box = document.querySelector(`.backdrop [data-line="${line}"]`)?.getBoundingClientRect();
      if (!box) return;
      const top = document.querySelector(".paper-bar")?.getBoundingClientRect().bottom ?? 0;
      const bottom = vv.offsetTop + vv.height - 16;
      if (box.bottom > bottom) window.scrollBy(0, box.bottom - bottom);
      else if (box.top < top) window.scrollBy(0, box.top - top - 8);
    };
    const fit = (e?: Event) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const el = e?.type === "focusout" ? null : document.activeElement;
        if (!typing(el)) base = window.innerHeight;
        const kb = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
        const open = typing(el) && window.matchMedia("(max-width: 980px)").matches && (kb > 120 || base - window.innerHeight > 120);
        root.style.setProperty("--kb", `${open ? kb : 0}px`);
        if (open) root.dataset.kbd = "";
        else delete root.dataset.kbd;
        if (open) caret();
      });
    };
    const onInput = (e: Event) => {
      if (e.target === ta.current && "kbd" in root.dataset) fit();
    };
    fit();
    vv.addEventListener("resize", fit);
    vv.addEventListener("scroll", fit);
    addEventListener("resize", fit);
    addEventListener("focusin", fit);
    addEventListener("focusout", fit);
    addEventListener("input", onInput);
    return () => {
      cancelAnimationFrame(raf);
      vv.removeEventListener("resize", fit);
      vv.removeEventListener("scroll", fit);
      removeEventListener("resize", fit);
      removeEventListener("focusin", fit);
      removeEventListener("focusout", fit);
      removeEventListener("input", onInput);
      delete root.dataset.kbd;
      root.style.removeProperty("--kb");
    };
  }, []);
  // ── 폰 키보드 (W) 끝 ──
  const resize = (w: number) => {
    const n = Math.round(Math.min(520, Math.max(260, w)));
    setSideW(n);
    document.documentElement.style.setProperty("--doc-side-w", `${n}px`);
    try {
      localStorage.setItem("doc-side-w", String(n));
    } catch {}
  };
  const drag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const el = e.currentTarget;
    const right = document.querySelector(".doc-side")!.getBoundingClientRect().right;
    el.setPointerCapture(e.pointerId);
    document.documentElement.dataset.dragging = "";
    const move = (ev: PointerEvent) => resize(right - ev.clientX);
    const up = () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      delete document.documentElement.dataset.dragging;
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
  };
  // 위 줄 제목을 누르면 그 자리에서 이름 바꾸기 (⋯ 안의 "이름 바꾸기"와 같은 것)
  const [naming, setNaming] = useState(false);
  async function saveTitle(input: HTMLInputElement) {
    const next = input.value.trim();
    setNaming(false);
    if (!next || next === title) return;
    const fd = new FormData();
    fd.set("title", next);
    const r = await renameDoc(docId, undefined, fd);
    if (r?.error) toast(r.error, "error"); // 고친 제목은 서버가 위 줄을 다시 그려서 보인다 (revalidatePath)
  }
  // Esc: 폰의 옆 칸을 닫는다 (창이 떠 있으면 창이 먼저). Ctrl/Cmd+\: 넓은 화면의 옆 칸을 접고 편다
  const sideKeys = useRef((_: KeyboardEvent) => {});
  sideKeys.current = (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "\\" && window.matchMedia(WIDE).matches) {
      e.preventDefault();
      setFold(!fold);
    } else if (e.key === "Escape" && sheet && !e.defaultPrevented && !document.querySelector("dialog[open]")) {
      e.preventDefault();
      closeSide();
    }
  };
  useEffect(() => {
    const on = (e: KeyboardEvent) => sideKeys.current(e);
    document.addEventListener("keydown", on);
    return () => document.removeEventListener("keydown", on);
  }, []);
  // 폰에서 옆 칸이 올라오면 고른 탭에 초점
  useEffect(() => {
    if (sheet && !window.matchMedia(WIDE).matches) document.querySelector<HTMLElement>(".doc-side [role=tab][aria-selected=true]")?.focus();
  }, [sheet]);
  const link = useRef<{ settle: () => Promise<boolean>; apply: (update: Uint8Array) => void }>(null);
  // 표와 사진 (lib/blocks.ts). at: 고치는 표의 원래 글. 비어 있으면 새로 넣는다
  const [dialog, setDialog] = useState<{ mode: "table" | "photo"; block: Block | null; at: string } | null>(null);
  const caret = useRef<number | null>(null);
  const gapEdit = useRef<{
    edit: (edits: Edit[], keep: string[]) => () => boolean; // 되돌리는 함수를 돌려준다
    replace: (find: string, next: string) => boolean;
    put: (edits: Edit[]) => void;
    keep: (ids: string[]) => void;
    unkeep: () => void;
  }>(null);
  useEffect(() => {
    const t = setTimeout(() => setCalm(plain), 500); // 적는 도중에 숫자가 깜박이지 않게
    return () => clearTimeout(t);
  }, [plain]);
  // 채점 기준표: 기준표에 있는데 글에 없는 것도 빈 곳으로 묻는다
  const [rubric, setRubric] = useState(rubricAt);
  const rub = useMemo(() => parseRubric(rubric), [rubric]);
  const needsOf = useCallback((t: string) => (rub.items.length ? rubricNeeds(rub, t) : []), [rub]);
  const [spellLeft, setSpellLeft] = useState(-1); // 내기 전 점검에서 남은 곳 (채점 기준의 맞춤법)
  const [spellWant, setSpellWant] = useState(false); // AI에게 "맞춤법 봐 줘" 하면 펼친다
  const gaps = useMemo(() => (readOnly ? [] : findGaps(calm, kind, kept, extra, added, needsOf(calm))), [calm, kind, kept, extra, added, readOnly, needsOf]);
  // "지금 할 것"에서 왔으면 (#ask, #gaps) 질문부터 연다. calm 이 차면 빈 곳을 다 찾은 뒤다
  useEffect(() => {
    if (!calm || readOnly || !["#ask", "#gaps"].includes(location.hash)) return;
    const one = location.hash === "#ask";
    history.replaceState(null, "", location.pathname);
    setStart(false);
    if (one) setOne(true);
    else openGaps();
  }, [calm, readOnly]);
  useEffect(() => {
    const go = () => HASH_TAB[location.hash] && show(HASH_TAB[location.hash]);
    go();
    addEventListener("hashchange", go);
    return () => removeEventListener("hashchange", go);
  }, []);
  const lastFetch = useRef(0);
  const loadAuthors = useCallback(async () => {
    lastFetch.current = Date.now();
    const res = await fetch(`/api/docs/${docId}/authors`).catch(() => null); // 끊겼으면 다음에
    if (res?.ok) setAuthors(await res.json());
  }, [docId]);

  useEffect(() => {
    const el = ta.current!;
    const doc = new Y.Doc();
    const text = doc.getText("body");
    Y.applyUpdate(doc, fromB64(initialState), "remote");
    // 이 기기에 남긴 사본을 합친다. 서버에 이미 있는 글은 두 번 들어가지 않는다
    const key = copyKey(meId, docId, created);
    const copy = readOnly ? null : readCopy(key);
    const mine = new Set([doc.clientID, ...(copy?.mine ?? [])]);
    let edited = !!copy;
    try {
      if (copy) Y.applyUpdate(doc, fromB64(copy.state), "remote");
    } catch {} // 깨진 사본
    el.value = text.toString();
    const clientsOf = () => {
      const out: number[] = [];
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      let item: any = (text as any)._start;
      while (item) {
        if (!item.deleted && item.content instanceof Y.ContentString)
          for (let k = 0; k < item.content.str.length; k++) out.push(item.id.client);
        item = item.right;
      }
      return out;
    };
    const recount = () => {
      const heads = headingLines(el.value); // 양식 소제목은 내가 쓴 글이 아니니 안 센다 (빈 양식이 "146자"로 보이지 않게)
      setCount(countText(el.value.split("\n").filter((_, i) => !heads.has(i)).join("\n").trim()));
      setFlags(checkRecord(el.value));
      setPlain(el.value);
      setView({ value: el.value, clients: ownersOf(clientsOf(), text.toString(), el.value, doc.clientID), me: doc.clientID });
      // 글 길이에 맞춰 늘어난다 (안에서 따로 스크롤하지 않게)
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight}px`;
    };
    recount();
    setCalm(el.value);
    setStatus((s) => (s === OPENING ? "저장됨" : s));
    if (early && document.activeElement === el) el.setSelectionRange(...early);

    // --- 내 편집 보내기 (200ms 모아서 한 번에, 실패하면 2초 뒤 다시) ---
    let pending: Uint8Array[] = [];
    let timer: ReturnType<typeof setTimeout> | undefined;
    let sending = false;

    /** back: 서버가 잃은 글을 되살려 보내는 것. 내 글이 어느 것인지도 알려 준다 */
    async function post(update: Uint8Array, back = false) {
      const res = await fetch(`/api/docs/${docId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        keepalive: update.length < 45_000, // 화면을 닫아도 끝까지 보낸다 (64KB까지만 된다)
        body: JSON.stringify({ update: toB64(update), ...(back && { mine: [...mine] }) }),
      });
      setStop(res.status === 401 ? "login" : res.status === 403 || res.status === 404 ? "gone" : "");
      if (!res.ok) throw new Error();
    }
    async function flush() {
      if (sending || pending.length === 0) return;
      sending = true;
      const update = Y.mergeUpdates(pending);
      pending = [];
      setStatus("저장 중…");
      try {
        await post(update);
        setStatus(pending.length ? "저장 중…" : "저장됨");
      } catch {
        pending.unshift(update);
        setStatus(navigator.onLine ? "저장 실패, 다시 시도 중…" : "인터넷 끊김, 이 기기에 저장함");
        timer = setTimeout(flush, 2000);
        return; // 2초 뒤에 다시. 바로 다시 보내면 끊긴 동안 0.2초마다 "저장 중…"과 번갈아 깜빡인다
      } finally {
        sending = false;
      }
      if (pending.length) schedule();
    }
    function schedule() {
      clearTimeout(timer);
      timer = setTimeout(flush, 200);
    }
    link.current = {
      apply: (u) => applyRemote(u),
      /** 쓴 글이 다 서버에 갈 때까지 기다린다. 10초 안에 못 보내면 false */
      async settle() {
        for (let i = 0; i < 50 && (pending.length || sending); i++) {
          await flush();
          if (pending.length || sending) await new Promise((r) => setTimeout(r, 200));
        }
        return !pending.length && !sending;
      },
    };

    // --- 이 기기에 사본 남기기 (내가 고친 문서만) ---
    let copyTimer: ReturnType<typeof setTimeout> | undefined;
    const keepCopy = () => {
      clearTimeout(copyTimer);
      if (edited && !readOnly) writeCopy(key, { t: Date.now(), state: toB64(Y.encodeStateAsUpdate(doc)), mine: [...mine] });
    };
    doc.on("update", (update: Uint8Array, origin: unknown) => {
      if (origin !== "remote") {
        edited = true;
        pending.push(update);
        schedule();
      }
      if (edited) {
        clearTimeout(copyTimer);
        copyTimer = setTimeout(keepCopy, 1000);
      }
    });

    // --- 서버와 맞추기: 빠진 편집을 받고, 서버에 없는 글은 보낸다 ---
    let resend: ReturnType<typeof setTimeout> | undefined;
    async function sync(others = false) {
      try {
        await flush();
        const res = await fetch(`/api/docs/${docId}`);
        if (!res.ok) return;
        const server = fromB64((await res.json()).state);
        applyRemote(server);
        if (readOnly) return;
        // 내가 쓴 것부터. 남의 글은 그 사람 기기가 보낼 시간을 준 뒤에도 없으면 대신 보낸다
        const lost = missing(server, others ? Y.encodeStateAsUpdate(doc) : ownPart(doc, server, mine));
        if (lost) await post(lost, true);
        clearTimeout(resend);
        if (!others && missing(server, Y.encodeStateAsUpdate(doc))) resend = setTimeout(() => sync(true), 8000);
      } catch {} // 다음에 연결될 때 다시 한다
    }

    // --- textarea 를 Y.Text 에 반영 ---
    function syncLocal() {
      const [pos, del, ins] = diff(text.toString(), el.value, document.activeElement === el ? el.selectionStart : undefined);
      if (!del && !ins) return;
      doc.transact(() => {
        if (del) text.delete(pos, del);
        if (ins) text.insert(pos, ins);
      }, "local");
    }

    // --- 남의 편집을 textarea 에 반영 (커서 유지) ---
    text.observe((e, tx) => {
      if (tx.origin === "local") return;
      const start = shiftPos(el.selectionStart, e.delta);
      const end = shiftPos(el.selectionEnd, e.delta);
      el.value = text.toString();
      recount();
      if (document.activeElement === el) el.setSelectionRange(start, end);
    });

    // --- 빈 곳 찾기: 답 넣기, 이대로 두기, 되돌리기 ---
    const keptMap = doc.getMap("gaps");
    const readKept = () => setKept(new Set(keptMap.keys()));
    keptMap.observe(readKept);
    readKept();
    const addedMap = doc.getMap("added");
    const readAdded = () => setAdded([...addedMap.keys()]);
    addedMap.observe(readAdded);
    readAdded();
    const history = new Y.UndoManager([text, keptMap], { trackedOrigins: new Set(["gap"]), captureTimeout: 0 });
    const change = (edits: Edit[], origin: string, keep: string[] = []) =>
      doc.transact(() => {
        for (const [a, b, next] of fromBack(edits)) {
          if (b > a) text.delete(a, b - a);
          if (next) text.insert(a, next);
        }
        for (const id of keep) keptMap.set(id, meId); // 누가 확인했는지 (기여도)
      }, origin);
    gapEdit.current = {
      edit(edits, keep) {
        change(edits, "gap", keep);
        setCalm(text.toString());
        return () => {
          const ok = history.undo() !== null;
          setCalm(text.toString());
          return ok;
        };
      },
      replace(find, next) {
        const at = text.toString().indexOf(find);
        if (at < 0 || text.toString().indexOf(find, at + 1) >= 0) return false;
        change([[at, at + find.length, next]], "fix");
        setCalm(text.toString());
        return true;
      },
      put(edits) {
        change(edits, "fix");
        setCalm(text.toString());
      },
      keep: (ids) => change([], "fix", ids),
      unkeep: () => doc.transact(() => [...keptMap.keys()].filter((id) => ruleOf(id) !== "new").forEach((id) => keptMap.delete(id)), "fix"),
    };
    const onPaste = (e: ClipboardEvent) => {
      // 한글·워드 표는 글자로만 붙으면 칸이 흩어진다. 표 모양으로 바꿔서 넣는다
      const plain = e.clipboardData?.getData("text/plain") ?? "";
      const rows = plain.includes("\t") || plain.length > 3000 ? null : pastedRows(e.clipboardData);
      if (rows) {
        e.preventDefault();
        document.execCommand("insertText", false, rows.map((r) => r.join("\t")).join("\n") + "\n");
        return;
      }
      if (plain.length < 200) return;
      const old = el.value.slice(el.selectionStart, el.selectionEnd);
      setTimeout(() => {
        setCalm(el.value);
        setPasted({ text: plain.replace(/\r\n?/g, "\n"), old });
      });
    };
    el.addEventListener("paste", onPaste);

    // 한글 조합 중에는 남의 편집을 모아 두었다가 조합이 다 끝난 뒤 (조합 이벤트 밖에서) 넣는다.
    // compositionend 안에서 글을 바꾸면 브라우저(사파리, 맥 크롬)가 마지막 글자를 예전 자리에 넣어서, 그 사이 위 글이 줄었으면 자모가 아래 칸(남이 맡은 칸)에 떨어진다
    let composing = false;
    let waiting: Uint8Array[] = [];
    let drainTimer: ReturnType<typeof setTimeout> | undefined;
    const drain = () => {
      drainTimer = undefined;
      if (composing || !waiting.length) return;
      syncLocal(); // 조합이 끝나고 들어온 마지막 글자부터
      const queued = waiting;
      waiting = [];
      queued.forEach((u) => Y.applyUpdate(doc, u, "remote"));
    };
    const drainSoon = () => {
      clearTimeout(drainTimer);
      drainTimer = setTimeout(drain, 0);
    };
    function applyRemote(update: Uint8Array) {
      if (composing || waiting.length) {
        waiting.push(update);
        if (!composing) drainSoon();
      } else Y.applyUpdate(doc, update, "remote");
    }

    // 조합 중인 글자(ㅎ→하→한)는 조합이 끝났을 때 한 번만 반영한다 (기여도 글자 수가 부풀지 않게)
    const onInput = () => {
      if (!composing) syncLocal();
      recount();
    };
    const onStart = () => {
      composing = true;
      clearTimeout(drainTimer); // 다음 글자 조합이 바로 이어지면 그 조합이 끝날 때까지 더 기다린다
    };
    const onEnd = () => {
      composing = false;
      syncLocal();
      recount();
      if (waiting.length) drainSoon();
    };
    el.addEventListener("input", onInput);
    el.addEventListener("compositionstart", onStart);
    el.addEventListener("compositionend", onEnd);

    // --- 실시간 수신 ---
    let first = true;
    const stopListening = listen(
      streamUrl(teamId, docId),
      (ev) => {
        if (ev.type === "ready") {
          if (!first) {
            setCommentsVersion((v) => v + 1);
            setSuggestionsVersion((v) => v + 1);
          }
          first = false;
          setStatus((s) => (s.startsWith("연결") ? "저장됨" : s));
          sync();
        } else if (ev.docId === docId && ev.type === "doc")
          applyRemote(fromB64(ev.update));
        else if (ev.docId === docId && ev.type === "comments")
          setCommentsVersion((v) => v + 1);
        else if (ev.docId === docId && ev.type === "suggestions")
          setSuggestionsVersion((v) => v + 1);
      },
      () => setStatus((s) => (s === "저장됨" ? "연결 끊김, 다시 연결 중…" : s)),
    );

    // 페이지를 떠날 때 못 보낸 편집이 있으면 경고
    const onLeave = (e: BeforeUnloadEvent) => {
      if (pending.length || sending) e.preventDefault();
    };
    window.addEventListener("beforeunload", onLeave);
    // 휴대폰은 다른 앱으로 넘어가면 화면이 그대로 꺼지기도 한다
    const onHide = () => {
      if (document.visibilityState !== "hidden") return;
      keepCopy();
      clearTimeout(timer);
      flush();
    };
    document.addEventListener("visibilitychange", onHide);
    // [Y 끊김] 탭을 닫을 때 visibilitychange 가 안 오는 브라우저(예전 사파리)도 있어서, 1초를 기다리지 않고 사본을 바로 남긴다
    window.addEventListener("pagehide", keepCopy);
    // 인터넷이 돌아오면 2초를 기다리지 않고 바로 보낸다
    const onOnline = () => {
      clearTimeout(timer);
      flush();
    };
    window.addEventListener("online", onOnline);

    return () => {
      stopListening();
      clearTimeout(timer);
      clearTimeout(drainTimer);
      clearTimeout(resend);
      keepCopy();
      flush();
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", keepCopy); // [Y 끊김]
      window.removeEventListener("online", onOnline);
      el.removeEventListener("input", onInput);
      el.removeEventListener("compositionstart", onStart);
      el.removeEventListener("compositionend", onEnd);
      window.removeEventListener("beforeunload", onLeave);
      el.removeEventListener("paste", onPaste);
      history.destroy();
      doc.destroy();
    };
  }, [docId, teamId, initialState, meId, created, readOnly, early]);

  // 아직 아무것도 안 쓴 문서는 위의 완성본·발표·질문 연습 단추를 숨긴다 (볼 게 없다). 쓰기 시작하면 보인다 (globals.css 의 doc-blank)
  useEffect(() => {
    const el = ta.current;
    if (!ready || !el) return;
    const empty = isBlank(el.value); // 서버(문서 화면)와 같은 셈
    el.closest("main")?.classList.toggle("doc-blank", empty);
    if (!empty) setStart(false); // 쓰기 시작하면 "어떻게 시작할까요?"도 걷는다
  }, [ready, count.chars]);
  // 넓은 화면에서 열리면 바로 쓸 수 있게 글 끝에 커서 (다른 칸에 이미 초점이 있으면 그대로)
  useEffect(() => {
    const el = ta.current;
    if (!ready || !el || readOnly || !window.matchMedia(WIDE).matches) return;
    if (document.activeElement && document.activeElement !== document.body) return;
    auto.current = true; // 저절로 둔 커서는 "누른 자리"로 치지 않는다 (표·사진은 결과 칸에)
    el.focus({ preventScroll: true });
    el.setSelectionRange(el.value.length, el.value.length);
    const off = () => {
      auto.current = false;
      follow.current();
    };
    el.addEventListener("pointerdown", off, { once: true });
    el.addEventListener("keydown", off, { once: true });
    return () => {
      el.removeEventListener("pointerdown", off);
      el.removeEventListener("keydown", off);
    };
  }, [ready, readOnly]);

  // 커서를 따라간다: 인용할 글, 표 넣을 자리, 누른 빈 곳.
  // React의 onSelect는 휴대폰에서 손잡이로 고른 글과, 화면이 준비되기 전에 누른 자리를 놓친다
  const follow = useRef(() => {});
  const auto = useRef(false);
  follow.current = () => {
    const t = ta.current;
    if (!t || document.activeElement !== t) return;
    const [a, b] = [t.selectionStart, t.selectionEnd];
    if (auto.current) return;
    caret.current = a;
    setQuote(t.value.slice(a, b).slice(0, 300));
    const g = gapsOpen && a === b ? gaps.find((x) => x.quote && x.start <= a && x.start + x.quote.length >= a) : undefined;
    if (g) setGapOn(g.id);
  };
  useEffect(() => {
    const on = () => follow.current();
    on();
    document.addEventListener("selectionchange", on);
    return () => document.removeEventListener("selectionchange", on);
  }, [ready]);

  // 처음 한 번(칸 동그라미에 쓴 사람), 쓴 사람 색을 켤 때, 모르는 사람의 글이 보이면 (15초에 한 번까지) 쓴 사람 목록을 다시 받는다
  useEffect(() => {
    loadAuthors();
  }, [who, loadAuthors]);
  useEffect(() => {
    if (Date.now() - lastFetch.current < 15000) return;
    if (view.clients.some((c) => c !== view.me && !(String(c) in authors.clients))) loadAuthors();
  }, [view, authors, loadAuthors]);

  const ownerOf = (c: number): number | null => (c === view.me ? meId : (authors.clients[String(c)] ?? null));
  const nameOf = (id: number) => (id === meId ? meName : authors.people[String(id)]) ?? "모둠원";
  const secs = useMemo(() => sections(view.value), [view.value]);
  const done = filledOf(secs);
  const share = useMemo(() => {
    if (!who) return [];
    const n = new Map<number | null, number>();
    view.clients.forEach((c, i) => {
      if (/\s/.test(view.value[i] ?? "")) return;
      const o = c === view.me ? meId : (authors.clients[String(c)] ?? null);
      n.set(o, (n.get(o) ?? 0) + 1);
    });
    const total = [...n.values()].reduce((a, b) => a + b, 0) || 1;
    return [...n].sort((a, b) => b[1] - a[1]).map(([id, k]) => ({ id, pct: Math.round((k / total) * 100) }));
  }, [who, view, authors, meId]);

  /** 칸마다 가장 많이 쓴 사람 (소제목 줄 → 사람 번호, 양식·AI·가져온 글이면 null). 칸 동그라미를 그 사람 색과 첫 글자로 */
  const cellBy = useMemo(() => {
    const v = view.value;
    const heads = [...headingLines(v)].sort((a, b) => a - b);
    const starts = [0];
    for (let i = 0; i < v.length; i++) if (v[i] === "\n") starts.push(i + 1);
    const out = new Map<number, number | null>();
    heads.forEach((k, n) => {
      const tally = new Map<number | null, number>();
      for (let i = starts[k + 1] ?? v.length; i < (n + 1 < heads.length ? starts[heads[n + 1]] : v.length); i++)
        if (!/\s/.test(v[i])) {
          const o = ownerOf(view.clients[i] ?? view.me);
          tally.set(o, (tally.get(o) ?? 0) + 1);
        }
      if (tally.size) out.set(k, [...tally].sort((a, b) => b[1] - a[1])[0][0]);
    });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, authors, meId]);
  const byStyle = (id: number | null | undefined) => (id == null ? undefined : ({ "--c": memberColor(nameOf(id)) } as React.CSSProperties));

  /** 소제목으로 가기: 그 아래 줄에 커서를 두고 화면을 옮긴다 */
  function goTo(line: number) {
    const el = ta.current;
    const row = document.querySelector<HTMLElement>(`.backdrop [data-line="${line}"]`);
    if (!el || !row) return;
    const lines = el.value.split("\n");
    const at = lines.slice(0, line + 1).reduce((n, l) => n + l.length + 1, 0);
    el.focus({ preventScroll: true });
    el.setSelectionRange(Math.min(at, el.value.length), Math.min(at, el.value.length));
    showLine(line, true);
  }

  /** 그 줄이 위에 붙어 있는 도구 줄에 가리지 않게 화면을 움직인다. always 가 아니면 안 보일 때만 */
  function showLine(line: number, always: boolean) {
    const box = document.querySelector(`.backdrop [data-line="${line}"]`)?.getBoundingClientRect();
    const paper = document.querySelector(".paper")?.getBoundingClientRect();
    if (!box || !paper) return;
    const bar = (document.querySelector(".doc-bar")?.getBoundingClientRect().bottom ?? 56) + (document.querySelector(".paper-bar")?.clientHeight ?? 0);
    if (!always && box.top >= bar && box.bottom <= window.innerHeight - 40) return;
    const top = always ? box.top - bar - 24 : Math.max(box.top - bar - 60, paper.top - 76); // 질문 칸이 화면 위로 밀리지 않게
    window.scrollTo({ top: top + window.scrollY, behavior: "smooth" });
  }

  /** 빈 곳을 채운다. ai 가 있으면 AI가 이은 문장이라서, 수정 제안으로 올리고 바로 수락해 AI가 쓴 글로 남긴다 */
  async function fillGap(g: Gap, next: (fresh: Gap) => string, ai?: { answer: string }): Promise<Filled> {
    const now = ta.current?.value ?? "";
    const edits = editsFor(now, kind, g.id, spaced(next), extra, added, needsOf(now));
    if (!edits || !gapEdit.current) return "그새 문장이 바뀌었어요. 다시 봐 주세요.";
    const text = edits[0][2];
    const after = applyEdits(now, edits);
    const again = againIn(after, kind, g, edits[0], kept, extra, added, needsOf(after));
    if (!ai) return { undo: gapEdit.current.edit(edits, again), text: text.trim() };

    const u = uniqueEdit(now, edits[0]);
    const r = await fetch(`/api/docs/${docId}/suggestions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...u, reason: `질문 "${g.ask}"에 한 답을 문장으로 이음`, request: `답 잇기: ${ai.answer}`, accept: true }),
    });
    if (!r.ok) return (await r.json().catch(() => ({}))).error ?? "넣지 못했어요.";
    if (again.length) gapEdit.current.keep(again);
    return { undo: () => gapEdit.current!.replace(u.replace, u.find), text: text.trim() };
  }

  /** 질문을 고르면 글에서 그 문장이 보이게 (화면이 넓을 때만. 휴대폰에서는 질문 옆에 문장이 있다) */
  function showGap(id: string) {
    setGapOn(id);
    const g = gaps.find((x) => x.id === id);
    if (!g || !window.matchMedia(WIDE).matches) return;
    showLine(calm.slice(0, g.start).split("\n").length - 1, false);
  }
  function openGaps() {
    setGapsOpen(true);
    setPasted(null);
    show("gaps");
  }

  /** 그냥 붙여 넣은 글을 도로 뺀 문서로 만드는 편집 */
  function unpaste(p?: Pasted): Edit[] {
    const at = p ? (ta.current?.value ?? "").indexOf(p.text) : -1;
    return at < 0 ? [] : [[at, at + p!.text.length, p!.old]];
  }
  /** 폰·태블릿에서 적으려고 누르면 적는 칸을 화면 위로: 제목·단추 줄은 위로 밀리고 도구 줄만 위에 붙는다.
   *  누르고 난 뒤(click)에 움직여야 누른 자리에 글자 자리가 그대로 남는다 */
  function lift() {
    const paper = ta.current?.closest<HTMLElement>(".paper");
    const bar = paper?.querySelector<HTMLElement>(".paper-bar");
    if (!paper || !bar || !matchMedia("(max-width: 900px)").matches) return;
    const top = paper.getBoundingClientRect().top + scrollY - (parseFloat(getComputedStyle(bar).top) || 0);
    if (scrollY < top - 2) scrollTo({ top, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }

  /** 자유 문서에 양식 칸 넣기: 문서 종류를 바꾸고, 그 양식의 소제목들을 빈 글에 넣는다 */
  async function addCells() {
    const k = kindOf(pick);
    const e = await setDocKind(docId, k.id);
    if (e) return setStatus(typeof e === "string" ? e : (e as { error: string }).error); // 둘러보기는 { error }
    setKind(k.id);
    gapEdit.current?.put([[0, 0, k.body]]);
    setStart(false);
  }

  /** 받은 글을 서버에서 넣거나({ text, … }) 되돌린다({ undo }). 못 했으면 까닭을 돌려준다 */
  async function sendDraft(d: ToPut | { undo: number }): Promise<string> {
    const fail = "인터넷이 끊겼어요. 다시 눌러 주세요.";
    const out0 = "text" in d ? unpaste(other?.pasted) : [];
    const back = out0.length ? gapEdit.current!.edit(out0, []) : null;
    let error = fail;
    if (await link.current!.settle()) {
      const res = await fetch(`/api/docs/${docId}/draft`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...d, pasted: out0.length ? other?.pasted?.text.length : 0 }),
      }).catch(() => null);
      const out = await res?.json().catch(() => null);
      if (res?.ok && out) {
        link.current!.apply(fromB64(out.update));
        const now = ta.current?.value ?? "";
        setCalm(now);
        setOther(null);
        setStart(false);
        setPut(null);
        if ("text" in d) landed(d, out, now);
        return "";
      }
      error = out?.error ?? fail;
    }
    back?.();
    return error;
  }
  /** 받은 글이 들어갔다. AI가 보탠 것부터 묻는다 */
  function landed(d: ToPut, out: { id: number; got: number; added: string[] }, now: string) {
    const n = out.added.length;
    setPut({ id: out.id, say: `${d.via} 글을 넣었어요${out.got > 1 ? ` (${out.got}칸)` : ""}. ${n ? `확인할 것 ${n}개` : "AI가 보탠 숫자, 출처 없음"}` });
    setGapOn(findGaps(now, kind, kept, extra, out.added, needsOf(now))[0]?.id ?? "");
    if (window.matchMedia(WIDE).matches) openGaps();
    else setOne(true);
  }

  const blocks = useMemo(() => blocksOf(view.value), [view.value]);
  function openBlock(mode: "table" | "photo", b?: Block) {
    const lines = (ta.current?.value ?? "").split("\n");
    // 커서가 표나 사진 줄에 있으면 그것을 고친다
    const line = caret.current === null ? -1 : (ta.current?.value ?? "").slice(0, caret.current).split("\n").length - 1;
    const block = b ?? blocks.find((x) => x.t === mode && x.from <= line && line <= x.to) ?? null;
    setDialog({ mode, block, at: block ? lines.slice(block.from, block.to + 1).join("\n") : "" });
  }
  /** 표나 사진을 글에 넣거나 바꾼다. next 가 ""이면 뺀다 */
  function putBlock(next: string) {
    const now = ta.current?.value ?? "";
    const old = dialog?.at ?? "";
    const at = old ? now.indexOf(old) : -1;
    setDialog(null);
    let edit: Edit;
    if (at >= 0) {
      const end = at + old.length;
      edit = [at, next || now[end] !== "\n" ? end : end + 1, next];
    } else {
      if (!next) return;
      const lines = now.split("\n");
      let line = lines.length - 1;
      if (caret.current !== null) line = now.slice(0, caret.current).split("\n").length - 1;
      else {
        // 아직 글을 누른 적이 없으면 결과 칸 끝에
        const i = secs.findIndex((s) => /결과|알아낸|자료/.test(s.title) && !/참고|결과와|해석/.test(s.title));
        if (i >= 0) line = (secs[i + 1]?.line ?? lines.length) - 1;
        while (line > (secs[i]?.line ?? 0) && !lines[line].trim()) line--;
      }
      line = blocks.find((b) => b.from <= line && line <= b.to)?.to ?? line; // 다른 표 한가운데면 그 표 아래에
      const from = lines.slice(0, line).reduce((n, l) => n + l.length + 1, 0);
      const blank = !lines[line].trim();
      edit = [from + (blank ? 0 : lines[line].length), from + lines[line].length, (blank ? "" : "\n") + next + (lines[line + 1]?.trim() ? "\n" : "")];
    }
    gapEdit.current?.put([edit]);
    caret.current = edit[0] + edit[2].length;
    ta.current?.setSelectionRange(caret.current, caret.current);
    setTimeout(() => showLine((ta.current?.value ?? "").slice(0, edit[0] + (edit[2].startsWith("\n") ? 1 : 0)).split("\n").length - 1, false), 60);
  }

  // 참고문헌 정리 (lib/cite.ts): 참고 칸에 있는 줄을 들고 열고, 정리한 줄로 그 칸을 바꾼다. 칸이 없으면 AI 활용 내역 앞(없으면 끝)에 만든다
  const [cite, setCite] = useState<string | null>(null);
  // lib/cite.ts 는 누를 때 받는다 (정리 창 CiteDialog 와 같은 묶음)
  async function openCite() {
    const { refsRange } = await import("@/lib/cite");
    const lines = (ta.current?.value ?? "").split("\n");
    const r = refsRange(lines, [...headingLines(lines.join("\n"))]);
    setCite(r ? lines.slice(r[1], r[2]).filter((l) => l.trim()).join("\n") : "");
  }
  async function putRefs(refs: string[]) {
    const { refsRange } = await import("@/lib/cite");
    setCite(null);
    const now = ta.current?.value ?? "";
    const lines = now.split("\n");
    const heads = [...headingLines(now)].sort((a, b) => a - b);
    const r = refsRange(lines, heads);
    const off = (i: number) => lines.slice(0, i).reduce((n, l) => n + l.length + 1, 0);
    const body = refs.join("\n");
    let edit: Edit;
    if (r && r[2] > r[1]) edit = [off(r[1]), off(r[2] - 1) + lines[r[2] - 1].length, body];
    else if (r) edit = [off(r[0]) + lines[r[0]].length, off(r[0]) + lines[r[0]].length, "\n" + body];
    else {
      const ai = heads.find((h) => /AI 활용/.test(lines[h]));
      edit = ai !== undefined ? [off(ai), off(ai), `참고 자료\n${body}\n\n`] : [now.length, now.length, `${now.endsWith("\n") || !now ? "" : "\n"}${now.trim() ? "\n" : ""}참고 자료\n${body}\n`];
    }
    // 한 번에 되돌릴 수 있게 되돌리기 기록에 남는 길로 (빈 곳 채우기와 같은 것)
    const undo = gapEdit.current?.edit([edit], []);
    toast(`참고 자료 ${refs.length}개를 정리했어요`, "ok", undo && { label: "되돌리기", run: () => void (undo() || toast("되돌리지 못했어요", "error")) });
    setTimeout(() => showLine((ta.current?.value ?? "").slice(0, edit[0] + 1).split("\n").length - 1, false), 60);
  }
  /** 실험 일지를 표로: 표 넣기와 같은 길로 결과 칸 끝에 */
  function putLab(text: string) {
    if (!text) return;
    caret.current = null;
    putBlock(text);
    toast("결과 칸에 표를 넣었어요");
    if (!window.matchMedia(WIDE).matches) setSheet(false);
  }

  // 배경 그림: 소제목 띠, 쓴 사람 색, 빈 곳 밑줄. 글자는 투명하고 위의 textarea 글자와 정확히 겹친다.
  const backdrop = useMemo(() => {
    let pos = 0;
    let h = 0;
    const heads = headingLines(view.value);
    const at = new Map(blocks.flatMap((b) => Array.from({ length: b.to - b.from + 1 }, (_, i) => [b.from + i, b] as const)));
    const lines = view.value.split("\n");
    // 칸: 소제목 줄이 칸 머리, 다음 소제목 앞까지가 쓰는 칸. 첫 소제목 앞 줄은 칸 밖
    const top = heads.size ? Math.min(...heads) : -1;
    // 별자리: 칸마다 왼쪽에 별 하나. 글이 들어간 칸은 별이 켜지고, 별과 별 사이를 선으로 잇는다 (globals.css "별자리 원고")
    const order = [...heads].sort((a, b) => a - b);
    const lit = new Set(order.filter((k, n) => lines.slice(k + 1, order[n + 1] ?? lines.length).some((l) => l.trim())));
    const last = order.length ? order[order.length - 1] : -1;
    let cur = -1; // 이 줄이 든 칸의 소제목 줄
    // 아직 빈 칸에는 소제목 바로 아래 줄에 뭘 쓰면 되는지와 예시를 흐리게 (lib/gaps.ts 의 writeHint)
    const hints = new Map<number, string>();
    if (!readOnly)
      for (const k of heads) {
        let j = k + 1;
        while (j < lines.length && !heads.has(j) && !lines[j].trim()) j++;
        const say = j > k + 1 && (j === lines.length || heads.has(j)) ? guide[guideKey(lines[k])] || writeHint(lines[k].trim()) : "";
        if (say) hints.set(k + 1, say);
      }
    return lines.map((line, i) => {
      const start = pos;
      pos += line.length + 1;
      const head = heads.has(i);
      if (head) (h++, (cur = i));
      let body: React.ReactNode = line || "\u200b";
      if (who && line) {
        const parts: React.ReactNode[] = [];
        let j = 0;
        while (j < line.length) {
          const o = ownerOf(view.clients[start + j] ?? view.me);
          let k = j + 1;
          while (k < line.length && ownerOf(view.clients[start + k] ?? view.me) === o) k++;
          const c = o === null ? null : memberColor(nameOf(o));
          parts.push(
            <span key={j} className={c ? "by" : "by by-none"} style={c ? ({ "--c": c } as React.CSSProperties) : undefined}>
              {line.slice(j, k)}
            </span>,
          );
          j = k;
        }
        body = parts;
      } else if (gapsOpen && calm === view.value) {
        const marks = gaps.filter((g) => g.quote && g.start >= start && g.start < pos);
        if (marks.length) {
          const parts: React.ReactNode[] = [];
          let j = 0;
          for (const g of marks.sort((a, b) => a.start - b.start)) {
            const a = g.start - start;
            if (a < j) continue; // 한 문장에 빈칸이 여럿이면 한 번만
            parts.push(line.slice(j, a), <span key={g.id} className={g.id === gapOn ? "gap-mark on" : "gap-mark"}>{line.slice(a, a + g.quote.length)}</span>);
            j = a + g.quote.length;
          }
          body = [...parts, line.slice(j)];
        }
      }
      return (
        <div
          key={i}
          data-line={i}
          className={
            [
              head ? "bd-h" : top >= 0 && i > top ? "bd-in" : "",
              !head && at.has(i) ? (line.includes("\t") ? "bd-t bd-row" : "bd-t") : "",
              i === top ? "bd-top" : "",
              head && lit.has(i) ? "lit" : "",
              head && i === last ? "bd-last" : "",
              !head && cur >= 0 && i < last ? (lit.has(cur) ? "sky lit" : "sky") : "",
              top >= 0 && i === lines.length - 1 ? "bd-end" : "",
              hints.has(i) ? "bd-empty" : "",
            ].filter(Boolean).join(" ") || undefined
          }
          data-n={head ? h : undefined}
          data-hint={hints.get(i)}
          data-by={head && cellBy.get(i) != null ? nameOf(cellBy.get(i)!).charAt(0) : undefined}
          style={head ? byStyle(cellBy.get(i)) : undefined}
        >
          {body}
          {head && <i className="bd-ink" />}
          {at.get(i)?.from === i && blockButton(at.get(i)!)}
        </div>
      );
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, who, authors, gaps, gapsOpen, gapOn, calm, blocks, readOnly, cellBy]);

  /** 글 옆에 뜨는 작은 단추: 표 고치기, 사진 미리 보기 */
  function blockButton(b: Block) {
    const label = b.t === "table" ? "표 고치기" : `사진: ${b.name}`;
    return (
      <button type="button" className="bd-chip" tabIndex={-1} disabled={readOnly} title={label} onClick={() => openBlock(b.t, b)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {b.t === "table" ? !readOnly && <Pencil size={14} /> : <img key={b.name} src={photoUrl(docId, b.name)} alt="" loading="lazy" onError={(e) => (e.currentTarget.hidden = true)} />}
      </button>
    );
  }

  // 옆 칸 탭: 이름과 개수
  const tabs: [Tab, string, number?][] = [
    ...(readOnly ? [] : [["gaps", "빈 곳", gaps.length] as [Tab, string, number]]),
    ["talk", "댓글"],
    ["check", "점검"],
    ["origin", "근거"],
    ["space", "우주"],
    ["team", "같이", claim.others] as [Tab, string, number], // 같이 쓰기 (A)
    ...(readOnly ? [] : [["ai", "AI"] as [Tab, string]]),
    ...(labOn ? [["lab", "일지"] as [Tab, string]] : []),
  ];

  return (
    <>
      <header
        className="ui-appbar doc-bar"
        data-naming={naming || undefined}
        data-edit={readOnly ? undefined : ""}
        onClick={(e) => !readOnly && !naming && (e.target as Element).closest(".ui-appbar-title") && setNaming(true)}
        onKeyDown={(e) => {
          // 제목에 초점을 두고 Enter 나 F2 로도 이름 바꾸기
          if (readOnly || naming || !(e.key === "Enter" || e.key === "F2") || !(e.target as Element).closest(".ui-appbar-title")) return;
          e.preventDefault();
          setNaming(true);
        }}
      >
        {head}
        {naming && (
          <input
            className="doc-title-edit"
            aria-label="새 제목"
            defaultValue={title}
            maxLength={100}
            autoFocus
            onFocus={(e) => e.currentTarget.select()}
            onBlur={(e) => saveTitle(e.currentTarget)}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              if (e.key === "Enter") (e.preventDefault(), e.currentTarget.blur());
              else if (e.key === "Escape") (e.preventDefault(), (e.currentTarget.value = title), e.currentTarget.blur());
            }}
          />
        )}
        <span className={status === "저장됨" ? "status-pill ok" : "status-pill"} data-tip={status === "저장됨" ? status : undefined} role="status">
          <span className={status === "저장됨" ? "dot on" : "dot"} />
          <span className="status-text">{status}</span>
        </span>
        <Presence teamId={teamId} docId={docId} meId={meId} />
        {actions}
      </header>
    <div className="doc-layout" data-fold={fold || undefined}>
      <div className="paper">
        <div className="paper-bar">
          {/* 도구는 한 줄: 채우기(빈 곳, AI), 넣기(표, 사진), 보기(우주, 쓴 사람), 폰에서는 옆 칸 열기, 끝에 글자 수 */}
          <div className="paper-tools" role="toolbar" aria-label="도구">
            {!readOnly && (
              <span className="tool-set" role="group" aria-label="채우기">
                <button type="button" className="tool gap-btn" aria-pressed={gapsOpen} onClick={() => (gapsOpen ? setGapsOpen(false) : openGaps())}>
                  <b className="gap-count">{gaps.length}</b>
                  <span>빈 곳</span>
                </button>
                <button type="button" className="tool ai-btn" aria-label="AI, 쓰던 AI로 쓰기" title="쓰던 AI로 쓰기" onClick={() => setOther({})}>
                  <Bot size={20} strokeWidth={1.75} />
                  <span>AI</span>
                </button>
              </span>
            )}
            {!readOnly && (
              <span className={record ? "tool-set hide-sm" : "tool-set"} role="group" aria-label="넣기">
                <button type="button" className="tool" aria-label="표 넣기" onClick={() => openBlock("table")}>
                  <Table2 size={20} strokeWidth={1.75} />
                  <span>표</span>
                </button>
                <button type="button" className="tool" aria-label="사진 넣기" onClick={() => openBlock("photo")}>
                  <ImageIcon size={20} strokeWidth={1.75} />
                  <span>사진</span>
                </button>
                <button type="button" className="tool cite-btn" aria-label="참고 자료, 참고문헌 정리" data-tip="참고 자료 정리" onClick={openCite}>
                  <BookMarked size={20} strokeWidth={1.75} />
                  <span>참고</span>
                </button>
              </span>
            )}
            <span className="tool-set" role="group" aria-label="보기">
              <button type="button" className="tool space-btn" onClick={() => setSpace(true)}>
                {/* 밤하늘 동그라미 안에 로고의 별자리 */}
                <svg className="sky-disc" width="22" height="22" viewBox="0 0 22 22" aria-hidden>
                  <path d="M5.5 14.5 10.5 7l6 4.5" fill="none" stroke="#fff" strokeWidth="1" opacity="0.5" />
                  <circle cx="5.5" cy="14.5" r="2" fill="#ff4d8d" />
                  <circle cx="10.5" cy="7" r="1.8" fill="#ffb020" />
                  <circle cx="16.5" cy="11.5" r="2.1" fill="#3d7bff" />
                </svg>
                <span>
                  <span className="hide-sm">키워드 </span>우주
                </span>
              </button>
              {!alone && (
                <button type="button" className="tool who-btn" aria-label="쓴 사람 색" title="쓴 사람 색" aria-pressed={who} onClick={() => setWho((v) => !v)}>
                  <i className="who-dots" aria-hidden />
                  <span>쓴 사람</span>
                </button>
              )}
            </span>
            {/* 늘 그려 두고 접혔을 때만 보인다 (editor.css): 그리기 전에 접은 것과 같이 나와서 도구 줄이 밀리지 않는다 */}
            <span className="tool-set only-wide side-open-set" role="group" aria-label="옆 칸">
              <button type="button" className="tool side-open" data-tip="옆 칸 열기" data-key={"Ctrl+\\"} onClick={() => setFold(false)}>
                <PanelRightOpen size={20} strokeWidth={1.75} aria-hidden />
                <span>옆 칸</span>
              </button>
            </span>
            <span className="tool-set only-sm" role="group" aria-label="옆 칸">
              <button type="button" className="tool" onClick={() => show("talk")}>
                <MessageSquare size={20} strokeWidth={1.75} aria-hidden />
                <span>댓글</span>
              </button>
              <button type="button" className="tool" onClick={() => show("check")}>
                <ListChecks size={20} strokeWidth={1.75} aria-hidden />
                <span>점검</span>
              </button>
              {labOn && (
                <button type="button" className="tool" onClick={() => show("lab")}>
                  <FlaskConical size={20} strokeWidth={1.75} aria-hidden />
                  <span>일지</span>
                </button>
              )}
            </span>
            {flags.length > 0 && (
              <button type="button" className="flag-btn" aria-expanded={showFlags} onClick={() => setShowFlags((v) => !v)}>
                <TriangleAlert size={16} aria-hidden /> 기재 주의 <b>{flags.length}</b>
              </button>
            )}
            {(record || kind === "free") && (
              <select aria-label="생기부 바이트 한도" value={preset} onChange={(e) => setPreset(Number(e.target.value))}>
                {BYTE_PRESETS.map((p, i) => (
                  <option key={p.label} value={i}>
                    {p.label}
                  </option>
                ))}
              </select>
            )}
            <span className="counter" title={`공백 빼고 ${count.noSpace.toLocaleString()}자. 소제목은 빼고 세요. NEIS: 한글 3바이트, 영문, 숫자, 공백 1바이트, 엔터 2바이트`}>
              {count.chars.toLocaleString()}자{" "}
              <b className={limit && count.bytes > limit ? "over" : ""}>
                {count.bytes.toLocaleString()}
                {limit ? ` / ${limit.toLocaleString()}` : ""} 바이트
              </b>
            </span>
          </div>
          {secs.length > 0 && (
            <nav className="doc-outline" aria-label="목차">
              <span className="doc-outline-sum">
                {done.n}/{done.of}칸
              </span>
              {secs.map((x, n) => (
                <button
                  key={x.line}
                  type="button"
                  className={x.chars > 0 ? "doc-outline-item filled" : "doc-outline-item"}
                  onClick={() => goTo(x.line)}
                  title={`${x.title} (${x.limit ? `공백까지 ${x.all}자` : `${x.chars}자`}${cellBy.get(x.line) != null ? `, 쓴 사람 ${nameOf(cellBy.get(x.line)!)}` : ""})`}
                >
                  <i style={byStyle(cellBy.get(x.line))} aria-hidden>
                    {cellBy.get(x.line) != null ? nameOf(cellBy.get(x.line)!).charAt(0) : n + 1}
                  </i>
                  <span>{x.title.length > 14 ? x.title.slice(0, 13) + "…" : x.title}</span>
                  <small className={x.limit && x.all > x.limit.max ? "over" : undefined}>
                    {x.limit ? `${x.all}/${x.limit.max === Infinity ? `${x.limit.min}+` : x.limit.max}자` : x.chars > 0 ? `${x.chars.toLocaleString()}자` : ""}
                  </small>
                </button>
              ))}
            </nav>
          )}
        </div>
        {stop && !readOnly && (
          <p className="banner" role="alert">
            {stop === "login" ? (
              <span>
                로그인이 풀려 저장이 멈췄어요. <a href={`/login?next=/docs/${docId}`}>다시 로그인하기</a>
              </span>
            ) : (
              <span>이 보고서에 저장할 수 없어요. 쓴 글을 복사해 두세요.</span>
            )}
          </p>
        )}
        {start && !pasted && (
          <p className="banner gap-found">
            {kind === "free" && !plain.trim() ? (
              <>
                <span>글 종류</span>
                <select aria-label="글 종류" value={pick} onChange={(e) => setPick(e.target.value)}>
                  {KINDS.filter((k) => k.body).map((k) => (
                    <option key={k.id} value={k.id}>{k.label}</option>
                  ))}
                </select>
                <button type="button" className="btn-sm btn-primary" onClick={addCells}>칸 넣기</button>
              </>
            ) : (
              <span>어떻게 시작할까요?</span>
            )}
            {gaps.length > 0 && (
              <button type="button" className="btn-sm btn-primary" onClick={() => (setStart(false), setOne(true))}>질문에 답하면서 시작</button>
            )}
            <button type="button" className="btn-sm" onClick={() => setOther({ got: true })}>AI가 써 준 글 넣기</button>
            <button type="button" className="btn-sm btn-ghost" onClick={() => setStart(false)}>그냥 쓰기</button>
          </p>
        )}
        {showFlags && flags.length > 0 && (
          <ul className="flags">
            {flags.map((f) => (
              <li key={f.start}>
                <button
                  type="button"
                  className="btn-ghost btn-sm"
                  onClick={() => {
                    ta.current?.focus();
                    ta.current?.setSelectionRange(f.start, f.end);
                  }}
                >
                  <mark>{f.text}</mark>
                </button>
                <span>{f.why}</span>
              </li>
            ))}
            <li className="ui-meta">2026학년도 기재요령 기준</li>
          </ul>
        )}
        {limit > 0 && (
          <div className="meter" aria-hidden>
            <span
              className={count.bytes > limit ? "over" : ""}
              style={{ width: `${Math.min(100, (count.bytes / limit) * 100)}%` }}
            />
          </div>
        )}
        {who && (
          <div className="who-legend" role="status">
            <div className="who-bar" aria-hidden>
              {share.map((p) => (
                <span
                  key={String(p.id)}
                  style={{ width: `${p.pct}%`, background: p.id === null ? undefined : memberColor(nameOf(p.id)) }}
                  className={p.id === null ? "none" : undefined}
                />
              ))}
            </div>
            <ul>
              {share.map((p) => (
                <li key={String(p.id)}>
                  <i
                    className={p.id === null ? "none" : undefined}
                    style={p.id === null ? undefined : { background: memberColor(nameOf(p.id)) }}
                  />
                  {p.id === null ? "양식·AI 제안·가져온 글" : nameOf(p.id)} <b>{p.pct}%</b>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="ink">
        <div className="backdrop" aria-hidden>
          {backdrop}
        </div>
        <textarea
          ref={ta}
          aria-label="문서 내용"
          onClick={lift}
          readOnly={readOnly || !ready}
          defaultValue={ready ? undefined : first}
          rows={20}
          placeholder={readOnly ? "" : "내용을 입력하세요"}
        />
        </div>
        {pasted && (
          <p className="banner gap-found gap-note">
            <span>AI가 써 준 글인가요?</span>
            <button type="button" className="btn-sm btn-primary" onClick={() => (setOther({ got: true, pasted }), setPasted(null))}>AI가 쓴 글이에요</button>
            {gaps.length > 0 && <button type="button" className="btn-sm" onClick={openGaps}>빈 곳 {gaps.length} 채우기</button>}
            <button type="button" className="btn-sm btn-ghost" onClick={() => setPasted(null)}>닫기</button>
          </p>
        )}
        {put && (
          <p className="banner gap-found gap-note">
            <span role="status">{put.say}</span>
            <button type="button" className="btn-sm" onClick={async () => { const e = await sendDraft({ undo: put.id }); if (e) setPut({ ...put, say: e }); }}>되돌리기</button>
            <button type="button" className="btn-sm btn-ghost" onClick={() => setPut(null)}>닫기</button>
          </p>
        )}
      </div>
      {dialog?.mode === "table" && (
        <TableDialog start={dialog.block?.t === "table" ? dialog.block : null} tone={toneOf(plain, "da")} onSave={putBlock} onRemove={() => putBlock("")} onClose={() => setDialog(null)} />
      )}
      {dialog?.mode === "photo" && (
        <PhotoDialog docId={docId} teamId={teamId} start={dialog.block?.t === "photo" ? dialog.block : null} onSave={putBlock} onRemove={() => putBlock("")} onClose={() => setDialog(null)} />
      )}
      {cite !== null && <CiteDialog docId={docId} start={cite} onSave={putRefs} onClose={() => setCite(null)} />}
      {other && (
        <OtherAi
          docId={docId}
          title={title}
          kind={kind}
          text={applyEdits(ta.current?.value ?? "", unpaste(other.pasted))}
          bytes={limit}
          rubric={rub.items.map((x) => x.text + (x.points ? ` (${x.points}점)` : ""))}
          names={[...teachers.map((name) => ({ name, as: "선생님" })), meName, ...crew, ...Object.values(authors.people), ...schools.map((school) => ({ school }))]}
          got={!!other.got}
          start={other.pasted?.text ?? ""}
          onPut={sendDraft}
          onAsk={() => (setOther(null), setStart(false), setOne(true))}
          onClose={() => setOther(null)}
        />
      )}
      {/* 옆 칸: 탭 하나에 한 가지. 안 보이는 탭도 그대로 두어서 (hidden) 하던 것이 남는다. 폰에서는 아래에서 올라온다 */}
      {/* 넓은 화면: 왼쪽 가장자리를 끌거나 화살표로 너비를 바꾼다 */}
      <div
        className="doc-side-grip"
        role="separator"
        aria-orientation="vertical"
        aria-label="옆 칸 너비"
        aria-valuemin={260}
        aria-valuemax={520}
        aria-valuenow={sideW}
        tabIndex={0}
        onPointerDown={drag}
        onDoubleClick={() => resize(360)}
        onKeyDown={(e) => {
          const d = ({ ArrowLeft: 20, ArrowRight: -20 } as Record<string, number>)[e.key];
          if (d) (e.preventDefault(), resize(sideW + d));
          else if (e.key === "Home") (e.preventDefault(), resize(260));
          else if (e.key === "End") (e.preventDefault(), resize(520));
        }}
      />
      {sheet && <div className="doc-scrim" aria-hidden onClick={closeSide} />}
      <aside className="rail doc-side" data-open={sheet || undefined} aria-label="옆 칸">
        <div className="doc-side-head">
          <div
            className="ui-tabs"
            role="tablist"
            aria-label="옆 칸"
            onKeyDown={(e) => {
              // 화살표, Home, End 로 탭 옮기기
              const i = tabs.findIndex(([id]) => id === tab);
              const j = ({ ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 } as Record<string, number>)[e.key];
              if (j === undefined) return;
              e.preventDefault();
              const id = tabs[(j + tabs.length) % tabs.length][0];
              setTab(id);
              document.getElementById(`tab-${id}`)?.focus();
            }}
          >
            {tabs.map(([id, label, n]) => (
              <button key={id} type="button" role="tab" id={`tab-${id}`} tabIndex={tab === id ? 0 : -1} aria-selected={tab === id} aria-controls={`pane-${id}`} onClick={() => setTab(id)}>
                {label}
                {n ? <span className="ui-num">{n}</span> : null}
              </button>
            ))}
          </div>
          <button type="button" className="icon-btn doc-side-close" aria-label="옆 칸 닫기" title={"옆 칸 닫기 (Ctrl+\\)"} onClick={closeSide}>
            <PanelRightClose className="only-wide" size={20} aria-hidden />
            <X className="only-sm" size={20} aria-hidden />
          </button>
        </div>
        <div className="doc-tab" role="tabpanel" id="pane-gaps" aria-labelledby="tab-gaps" hidden={tab !== "gaps"}>
          {!readOnly && (
            <GapPanel
              docId={docId}
              title={title}
              kind={kind}
              gaps={gaps}
              kept={[...kept].filter((id) => ruleOf(id) !== "new").length}
              alone={alone}
              serverAi={serverAi}
              open={gapsOpen}
              setOpen={(v) => (v ? openGaps() : setGapsOpen(false))}
              one={one}
              setOne={setOne}
              active={gapOn}
              setActive={showGap}
              getText={() => ta.current?.value ?? ""}
              fill={fillGap}
              keep={(g) => gapEdit.current!.edit([], [g.id])}
              unkeep={() => gapEdit.current?.unkeep()}
              addExtra={(x) => setExtra((e) => [...e, ...x])}
              onAi={added.length ? undefined : () => (setOne(false), setOther({}))}
              left={count.noSpace >= 80 ? Math.max(0, spellLeft) : 0}
            />
          )}
        </div>
        <div className="doc-tab" role="tabpanel" id="pane-origin" aria-labelledby="tab-origin" hidden={tab !== "origin"}>
          {tab === "origin" && <OriginNote docId={docId} quote={quote} />}
        </div>
        <div className="doc-tab" role="tabpanel" id="pane-talk" aria-labelledby="tab-talk" hidden={tab !== "talk"}>
          <Suggestions
            docId={docId}
            version={suggestionsVersion}
            readOnly={readOnly}
          />
          <Comments
            docId={docId}
            quote={quote}
            clearQuote={() => setQuote("")}
            version={commentsVersion}
            readOnly={readOnly}
            canComment
            open={readOnly} // 선생님은 피드백이 할 일이라 펼쳐 둔다
          />
        </div>
        <div className="doc-tab" role="tabpanel" id="pane-check" aria-labelledby="tab-check" hidden={tab !== "check"} data-empty="점검할 글이 아직 없어요">
          {record && (
            <RecordCheck
              text={plain}
              area={(["subject", "auto", "club", "career", "behavior"] as const)[preset] ?? "subject"}
              onPick={(f) => {
                ta.current?.focus();
                ta.current?.setSelectionRange(f.start, f.end);
              }}
            />
          )}
          {count.noSpace >= 80 && (
            <section className="fold crit">
              <div className="fold-head">
                <h3>평가요소</h3>
                {!readOnly && (
                  <button type="button" className="btn-sm" onClick={askCriteria}>
                    질문 받기
                  </button>
                )}
              </div>
              <CriteriaSummary text={calm} kind={record ? "record" : "report"} onPick={readOnly ? undefined : askCriteria} />
            </section>
          )}
          {!readOnly && drawn("check") && count.noSpace >= 80 && ( // 소제목 말고 쓴 글이 좀 쌓이면
            <Spell
              docId={docId}
              text={calm}
              getText={() => ta.current?.value ?? ""}
              fix={(fs) => gapEdit.current?.edit(editsOf(fs), []) ?? null}
              onCount={setSpellLeft}
              open={gaps.length === 0 || spellWant}
            />
          )}
          {!readOnly && drawn("check") && (!record || rubric) && (
            <Rubric
              docId={docId}
              text={calm}
              rubric={rubric}
              setRubric={setRubric}
              due={due}
              spell={spellLeft}
              asks={gaps.filter((g) => g.why.startsWith("채점 기준")).length}
              onAsk={() => {
                setGapOn(gaps.find((g) => g.why.startsWith("채점 기준"))?.id ?? gapOn);
                openGaps();
              }}
              open={kind === "assessment"}
            />
          )}
          {drawn("check") && <SourceCheck
            docId={docId}
            text={calm}
            onLine={(line) => {
              const el = ta.current;
              if (!el) return;
              const lines = el.value.split("\n");
              const at = lines.slice(0, line).reduce((n, l) => n + l.length + 1, 0);
              el.focus({ preventScroll: true });
              el.setSelectionRange(at, at + (lines[line]?.length ?? 0));
              showLine(line, true);
            }}
          />}
        </div>
        <div className="doc-tab" role="tabpanel" id="pane-space" aria-labelledby="tab-space" hidden={tab !== "space"} data-empty="별이 아직 없어요">
          {(seen.has("space") || space) && <KeywordMap
            docId={docId}
            serverAi={serverAi}
            title={title}
            text={calm} // 치는 동안은 그대로 두고 손을 멈추면 바꾼다 (별자리를 다시 그리는 게 무겁다)
            career={career}
            skip={crew}
            open={space}
            setOpen={setSpace}
            onFind={(w) => {
              const el = ta.current;
              if (!el) return;
              const i = el.value.indexOf(w);
              if (i < 0) return;
              if (!space) el.focus({ preventScroll: true });
              el.setSelectionRange(i, i + w.length);
            }}
          />}
        </div>
        {labOn && (
          <div className="doc-tab" role="tabpanel" id="pane-lab" aria-labelledby="tab-lab" hidden={tab !== "lab"}>
            {drawn("lab") && <LabLog docId={docId} teamId={teamId} active={tab === "lab"} readOnly={readOnly} meName={meName} onTable={putLab} />}
          </div>
        )}
        {/* 같이 쓰기 (A) */}
        <div className="doc-tab" role="tabpanel" id="pane-team" aria-labelledby="tab-team" hidden={tab !== "team"}>
          <SectionClaim docId={docId} meId={meId} text={plain} readOnly={readOnly} state={claim} onGo={goTo} />
          {claim.askBox}
        </div>
        <div className="doc-tab" role="tabpanel" id="pane-ai" aria-labelledby="tab-ai" hidden={tab !== "ai"}>
          {!readOnly && drawn("ai") && (
            <AiPanel
              serverAi={serverAi}
              docId={docId}
              title={title}
              kind={kind}
              getText={() => ta.current?.value ?? ""}
              onOther={() => setOther({})}
              here={{
                spell: () => {
                  if (count.noSpace < 80) return false;
                  setSpellWant(true);
                  show("check");
                  return true;
                },
                gaps: openGaps,
                one: () => {
                  openGaps();
                  setOne(true);
                },
              }}
            />
          )}
        </div>
      </aside>
    </div>
    </>
  );
}

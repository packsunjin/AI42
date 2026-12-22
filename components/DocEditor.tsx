"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import KeywordMap from "./KeywordMap";
import { Palette, Sparkles } from "lucide-react";
import { isHeading, ownersOf, sections } from "@/lib/docView";
import { memberColor } from "./Avatar";
import * as Y from "yjs";
import { fromB64, toB64 } from "@/lib/b64";
import { diff, shiftPos } from "@/lib/textDiff";
import Comments from "./Comments";
import Suggestions from "./Suggestions";
import AiPanel from "./AiPanel";
import Presence from "./Presence";
import { listen, streamUrl } from "@/lib/stream";
import { checkRecord, countText, type Flag } from "@/lib/neis";
import { BYTE_PRESETS, kindOf } from "@/lib/templates";

/**
 * 여러 명이 동시에 쓰는 문서. 글은 Yjs(Y.Text)로 합치고, 화면은 평범한 textarea.
 * - 내가 쓴 것: textarea → Y.Text → 서버로 POST
 * - 남이 쓴 것: 서버(SSE) → Y.Text → textarea (내 커서 위치 유지)
 * - 한글 조합 중에는 내 글도 남의 편집도 반영하지 않고, 조합이 끝나면 한꺼번에 반영한다.
 */
export default function DocEditor({
  docId,
  teamId,
  title,
  initialState,
  meId,
  kind,
  serverAi = false,
  career = "",
  readOnly = false,
  meName = "나",
}: {
  docId: number;
  teamId: number;
  title: string;
  initialState: string;
  meId: number;
  kind: string;
  serverAi?: boolean; // 모둠 패스 + 운영자 키: API 키 없이 AI
  career?: string; // 키워드 우주의 진로 별
  readOnly?: boolean; // 선생님: 실시간으로 보기만 한다
  meName?: string;
}) {
  const ta = useRef<HTMLTextAreaElement>(null);
  const [status, setStatus] = useState("저장됨");
  const [count, setCount] = useState({ chars: 0, noSpace: 0, bytes: 0 });
  const [preset, setPreset] = useState(() => {
    const k = kindOf(kind).id;
    const i = ["setuk", "autonomy", "club", "career", "behavior"].indexOf(k === "selfeval" ? "setuk" : k);
    return i >= 0 ? i : BYTE_PRESETS.length - 1;
  });
  const limit = BYTE_PRESETS[preset].bytes;
  const [flags, setFlags] = useState<Flag[]>([]);
  const [plain, setPlain] = useState("");
  const [space, setSpace] = useState(false);
  const [showFlags, setShowFlags] = useState(false);
  const [quote, setQuote] = useState("");
  const [commentsVersion, setCommentsVersion] = useState(0);
  const [suggestionsVersion, setSuggestionsVersion] = useState(0);
  // 화면에 그릴 글과 글자마다 쓴 사람 (Yjs 편집기 번호)
  const [view, setView] = useState<{ value: string; clients: number[]; me: number }>({ value: "", clients: [], me: 0 });
  const [who, setWho] = useState(false);
  const [authors, setAuthors] = useState<{ clients: Record<string, number>; people: Record<string, string> }>({
    clients: {},
    people: {},
  });
  const lastFetch = useRef(0);
  const loadAuthors = useCallback(async () => {
    lastFetch.current = Date.now();
    const res = await fetch(`/api/docs/${docId}/authors`);
    if (res.ok) setAuthors(await res.json());
  }, [docId]);

  useEffect(() => {
    const el = ta.current!;
    const doc = new Y.Doc();
    const text = doc.getText("body");
    Y.applyUpdate(doc, fromB64(initialState), "remote");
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
      setCount(countText(el.value));
      setFlags(checkRecord(el.value));
      setPlain(el.value);
      setView({ value: el.value, clients: ownersOf(clientsOf(), text.toString(), el.value, doc.clientID), me: doc.clientID });
      // 글 길이에 맞춰 늘어난다 (안에서 따로 스크롤하지 않게)
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight}px`;
    };
    recount();

    // --- 내 편집 보내기 (200ms 모아서 한 번에, 실패하면 2초 뒤 다시) ---
    let pending: Uint8Array[] = [];
    let timer: ReturnType<typeof setTimeout> | undefined;
    let sending = false;

    async function flush() {
      if (sending || pending.length === 0) return;
      sending = true;
      const update = Y.mergeUpdates(pending);
      pending = [];
      setStatus("저장 중…");
      try {
        const res = await fetch(`/api/docs/${docId}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ update: toB64(update) }),
        });
        if (!res.ok) throw new Error();
        setStatus(pending.length ? "저장 중…" : "저장됨");
      } catch {
        pending.unshift(update);
        setStatus("저장 실패, 다시 시도 중…");
        timer = setTimeout(flush, 2000);
      } finally {
        sending = false;
      }
      if (pending.length) schedule();
    }
    function schedule() {
      clearTimeout(timer);
      timer = setTimeout(flush, 200);
    }
    doc.on("update", (update: Uint8Array, origin: unknown) => {
      if (origin === "local") {
        pending.push(update);
        schedule();
      }
    });

    // --- textarea 를 Y.Text 에 반영 ---
    function syncLocal() {
      const [pos, del, ins] = diff(text.toString(), el.value);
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

    let composing = false;
    let waiting: Uint8Array[] = [];
    function applyRemote(update: Uint8Array) {
      if (composing) waiting.push(update);
      else Y.applyUpdate(doc, update, "remote");
    }

    // 조합 중인 글자(ㅎ→하→한)는 조합이 끝났을 때 한 번만 반영한다 (기여도 글자 수가 부풀지 않게)
    const onInput = () => {
      if (!composing) syncLocal();
      recount();
    };
    const onStart = () => (composing = true);
    const onEnd = () => {
      composing = false;
      syncLocal();
      recount();
      const queued = waiting;
      waiting = [];
      queued.forEach((u) => Y.applyUpdate(doc, u, "remote"));
    };
    el.addEventListener("input", onInput);
    el.addEventListener("compositionstart", onStart);
    el.addEventListener("compositionend", onEnd);

    // --- 실시간 수신 ---
    let first = true;
    const stopListening = listen(
      streamUrl(teamId, docId),
      async (ev) => {
        if (ev.type === "ready") {
          if (!first) {
            // 다시 연결됨: 끊긴 동안의 편집을 받아 합치고, 못 보낸 편집은 다시 보낸다
            const res = await fetch(`/api/docs/${docId}`);
            if (res.ok) applyRemote(fromB64((await res.json()).state));
            setCommentsVersion((v) => v + 1);
            setSuggestionsVersion((v) => v + 1);
            flush();
          }
          first = false;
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

    return () => {
      stopListening();
      clearTimeout(timer);
      flush();
      el.removeEventListener("input", onInput);
      el.removeEventListener("compositionstart", onStart);
      el.removeEventListener("compositionend", onEnd);
      window.removeEventListener("beforeunload", onLeave);
      doc.destroy();
    };
  }, [docId, teamId, initialState]);

  // 처음 한 번, 그리고 모르는 사람의 글이 보이면 (15초에 한 번까지) 쓴 사람 목록을 다시 받는다
  useEffect(() => {
    if (who) loadAuthors(); // 켤 때마다 새로 받는다
  }, [who, loadAuthors]);
  useEffect(() => {
    if (!who || Date.now() - lastFetch.current < 15000) return;
    if (view.clients.some((c) => c !== view.me && !(String(c) in authors.clients))) loadAuthors();
  }, [who, view, authors, loadAuthors]);

  const ownerOf = (c: number): number | null => (c === view.me ? meId : (authors.clients[String(c)] ?? null));
  const nameOf = (id: number) => (id === meId ? meName : authors.people[String(id)]) ?? "모둠원";
  const secs = useMemo(() => sections(view.value), [view.value]);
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

  /** 소제목으로 가기: 그 아래 줄에 커서를 두고 화면을 옮긴다 */
  function goTo(line: number) {
    const el = ta.current;
    const row = document.querySelector<HTMLElement>(`.backdrop [data-line="${line}"]`);
    if (!el || !row) return;
    const lines = el.value.split("\n");
    const at = lines.slice(0, line + 1).reduce((n, l) => n + l.length + 1, 0);
    el.focus({ preventScroll: true });
    el.setSelectionRange(Math.min(at, el.value.length), Math.min(at, el.value.length));
    window.scrollTo({ top: row.getBoundingClientRect().top + window.scrollY - 150, behavior: "smooth" });
  }

  // 배경 그림: 소제목 띠, 쓴 사람 색. 글자는 투명하고 위의 textarea 글자와 정확히 겹친다.
  const backdrop = useMemo(() => {
    let pos = 0;
    let h = 0;
    return view.value.split("\n").map((line, i) => {
      const start = pos;
      pos += line.length + 1;
      const head = isHeading(line);
      if (head) h++;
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
      }
      return (
        <div key={i} data-line={i} className={head ? "bd-h" : undefined} data-n={head ? h : undefined}>
          {body}
        </div>
      );
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, who, authors]);

  return (
    <div className="doc-layout">
      <div className="paper">
        <div className="paper-bar">
          <span className="status-pill">
            <span className={status === "저장됨" ? "dot on" : "dot"} />
            {status}
          </span>
          <Presence teamId={teamId} docId={docId} meId={meId} />
          <span className="spacer" />
          <button type="button" className="btn-sm who-btn" aria-label="쓴 사람 색" aria-pressed={who} onClick={() => setWho((v) => !v)}>
            <Palette size={14} /> <span className="hide-sm">쓴 사람 색</span>
          </button>
          <button type="button" className="btn-sm space-btn" onClick={() => setSpace(true)}>
            <Sparkles size={14} /> 키워드 우주
          </button>
          {flags.length > 0 && (
            <button
              type="button"
              className="btn-sm flag-btn"
              aria-expanded={showFlags}
              onClick={() => setShowFlags((v) => !v)}
            >
              기재 주의 {flags.length}곳
            </button>
          )}
          <span className="counter" title="NEIS 기준: 한글 3바이트, 영문·숫자·공백 1바이트, 엔터 2바이트">
            {count.chars.toLocaleString()}자,{" "}
            <b className={limit && count.bytes > limit ? "over" : ""}>
              {count.bytes.toLocaleString()}
              {limit ? ` / ${limit.toLocaleString()}` : ""} 바이트
            </b>
            <small>공백 빼고 {count.noSpace.toLocaleString()}자</small>
          </span>
          <select aria-label="생기부 바이트 한도" value={preset} onChange={(e) => setPreset(Number(e.target.value))}>
            {BYTE_PRESETS.map((p, i) => (
              <option key={p.label} value={i}>
                {p.label}
              </option>
            ))}
          </select>
          {secs.length > 0 && (
            <nav className="doc-outline" aria-label="목차">
              <span className="doc-outline-sum">
                {secs.filter((x) => x.chars > 0).length}/{secs.length} 칸 채움
              </span>
              {secs.map((x, n) => (
                <button
                  key={x.line}
                  type="button"
                  className={x.chars > 0 ? "doc-outline-item filled" : "doc-outline-item"}
                  onClick={() => goTo(x.line)}
                  title={`${x.title} (${x.chars}자)`}
                >
                  <i>{n + 1}</i>
                  <span>{x.title.length > 14 ? x.title.slice(0, 13) + "…" : x.title}</span>
                  <small>{x.chars > 0 ? `${x.chars.toLocaleString()}자` : "비어 있음"}</small>
                </button>
              ))}
            </nav>
          )}
        </div>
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
            <li className="muted">
              2026학년도 기재요령을 간추린 자동 검사예요. 탐구 보고서에는 써도 되지만 생기부 재료로 낼 때는 빼세요.
            </li>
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
            <small>지금 글에서 각자 쓴 부분이에요. 지운 글은 빠져요. 기여도 보고서는 지운 것까지 셉니다.</small>
          </div>
        )}
        <div className="ink">
        <div className="backdrop" aria-hidden>
          {backdrop}
        </div>
        <textarea
          ref={ta}
          aria-label="문서 내용"
          readOnly={readOnly}
          rows={20}
          placeholder={
            readOnly
              ? ""
              : "여기에 쓰기 시작하세요. 모둠원이 쓰는 내용도 실시간으로 보여요."
          }
          onSelect={(e) => {
            const t = e.currentTarget;
            setQuote(
              t.value.slice(t.selectionStart, t.selectionEnd).slice(0, 300),
            );
          }}
        />
        </div>
      </div>
      <aside className="rail">
        {!readOnly && (
          <AiPanel
            serverAi={serverAi}
            docId={docId}
            title={title}
            getText={() => ta.current?.value ?? ""}
          />
        )}
        <KeywordMap
          docId={docId}
          serverAi={serverAi}
          title={title}
          text={plain}
          career={career}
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
        />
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
        />
      </aside>
    </div>
  );
}

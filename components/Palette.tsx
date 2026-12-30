"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";

type Team = { id: number; name: string; color: string };
type Hit = { kind: string; title: string; text: string; link: string; team: string };
type Item = { group: string; label: string; meta?: string; href: string; color?: string };

const ACTIONS: Item[] = [
  { group: "바로 가기", label: "새 모둠", href: "/teams#new" },
  { group: "바로 가기", label: "코드로 들어가기", href: "/teams#join" },
  { group: "바로 가기", label: "알림", href: "/notifications" },
  { group: "바로 가기", label: "설정", href: "/settings" },
];

/** 찾기 창을 연다 (Ctrl+K, 왼쪽 줄의 찾기) */
export const openPalette = () => dispatchEvent(new Event("palette"));

/** 가운데에 뜨는 찾기 창: 위는 입력, 아래는 결과. 화살표로 고르고 Enter 로 연다 */
export default function Palette({ teams }: { teams: Team[] }) {
  const ref = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const back = useRef<HTMLElement | null>(null);
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [at, setAt] = useState(0);

  useEffect(() => {
    const show = () => {
      const d = ref.current;
      if (!d || d.open) return input.current?.select();
      back.current = document.activeElement as HTMLElement | null;
      setQ("");
      setAt(0);
      d.showModal();
      setOpen(true);
      input.current?.focus();
    };
    addEventListener("palette", show);
    return () => removeEventListener("palette", show);
  }, []);

  // 칠 때마다 찾는다 (조금 멈췄을 때)
  useEffect(() => {
    if (!open) return;
    const c = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(q.trim())}`, { signal: c.signal })
        .then((r) => (r.ok ? r.json() : { hits: [] }))
        .then((j) => setHits(j.hits ?? []))
        .catch(() => {});
    }, q ? 150 : 0);
    return () => {
      clearTimeout(t);
      c.abort();
    };
  }, [q, open]);

  const items = useMemo(() => {
    const s = q.trim().toLowerCase();
    const has = (t: string) => !s || t.toLowerCase().includes(s);
    const list: Item[] = [
      ...teams.filter((t) => has(t.name)).map((t) => ({ group: "모둠", label: t.name, href: `/teams/${t.id}`, color: t.color })),
      ...hits.map((h) => ({ group: h.kind === "문서" ? "보고서" : h.kind, label: h.title, meta: h.team, href: h.link })),
      ...ACTIONS.filter((a) => has(a.label)),
    ];
    if (s) list.push({ group: "", label: `"${q.trim()}" 모두 찾기`, href: `/search?q=${encodeURIComponent(q.trim())}` });
    return list;
  }, [q, hits, teams]);

  useEffect(() => setAt(0), [q]);
  const cur = Math.min(at, items.length - 1);

  // 고른 줄이 보이게
  useEffect(() => {
    ref.current?.querySelector(`#pal-${cur}`)?.scrollIntoView({ block: "nearest" });
  }, [cur]);

  const close = () => ref.current?.close();
  const go = (it?: Item) => {
    if (!it) return;
    close();
    if (it.href.startsWith("/api/")) location.assign(it.href);
    else router.push(it.href);
    // 같은 화면의 #new 같은 칸에도 커서가 가게 (AppNav 가 hashchange 를 듣는다)
    if (it.href.includes("#")) setTimeout(() => dispatchEvent(new HashChangeEvent("hashchange")), 80);
  };

  const key = (e: React.KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    const n = items.length;
    if (!n) return;
    if (e.key === "ArrowDown") setAt((cur + 1) % n);
    else if (e.key === "ArrowUp") setAt((cur - 1 + n) % n);
    else if (e.key === "Home" && e.ctrlKey) setAt(0);
    else if (e.key === "End" && e.ctrlKey) setAt(n - 1);
    else if (e.key === "Enter") go(items[cur]);
    else return;
    e.preventDefault();
  };

  let last = "";
  return (
    <dialog
      ref={ref}
      className="palette"
      aria-label="찾기"
      onClose={() => {
        setOpen(false);
        back.current?.focus?.();
      }}
      onClick={(e) => e.target === ref.current && close()}
      onKeyDown={(e) => {
        // 브라우저가 Esc 닫기를 건너뛸 때도 닫히게
        if (e.key === "Escape" && !e.nativeEvent.isComposing) {
          e.preventDefault();
          close();
        }
      }}
    >
      <div className="pal-box">
        <label className="pal-input">
          <Search size={18} aria-hidden />
          <input
            ref={input}
            type="search"
            name="q"
            value={q}
            maxLength={50}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={key}
            placeholder="모둠, 문서, 할 일 찾기"
            aria-label="찾을 말"
            role="combobox"
            aria-expanded="true"
            aria-controls="pal-list"
            aria-activedescendant={items.length ? `pal-${cur}` : undefined}
            autoComplete="off"
            enterKeyHint="go"
          />
          <kbd>Esc</kbd>
        </label>
        <ul id="pal-list" role="listbox" aria-label="결과" className="pal-list">
          {items.map((it, i) => {
            const head = it.group && it.group !== last ? it.group : "";
            last = it.group;
            return [
              head && (
                <li key={`h${i}`} role="presentation" className="pal-group">
                  {head}
                </li>
              ),
              <li
                key={i}
                id={`pal-${i}`}
                role="option"
                aria-selected={i === cur}
                className="pal-item"
                onMouseMove={() => i !== cur && setAt(i)}
                onClick={() => go(it)}
              >
                {it.color && <i style={{ background: it.color }} aria-hidden />}
                <span>{it.label}</span>
                {it.meta && <small>{it.meta}</small>}
              </li>,
            ];
          })}
          {!items.length && <li className="pal-group">결과 없음</li>}
        </ul>
      </div>
    </dialog>
  );
}

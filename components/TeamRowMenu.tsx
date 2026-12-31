"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { MoreHorizontal } from "lucide-react";
import { renameTeam } from "@/app/people";
import Sheet from "./Sheet";

/** 왼쪽 줄 모둠 줄의 ⋯: 마우스를 올리면 보이고, 누르면 작은 메뉴. 팀장(owner)에게만 이름 바꾸기 */
export default function TeamRowMenu({ id, name, owner = false, description = "" }: { id: number; name: string; owner?: boolean; description?: string }) {
  const [open, setOpen] = useState(false);
  const [rename, setRename] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    box.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus();
    const out = (e: PointerEvent) => !box.current?.parentElement?.contains(e.target as Node) && setOpen(false);
    addEventListener("pointerdown", out);
    return () => removeEventListener("pointerdown", out);
  }, [open]);

  const key = (e: React.KeyboardEvent) => {
    const all = [...(box.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? [])];
    const i = all.indexOf(document.activeElement as HTMLElement);
    const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: all.length - 1 }[e.key];
    if (to !== undefined) {
      e.preventDefault();
      all[(to + all.length) % all.length]?.focus();
    } else if (e.key === "Escape" || e.key === "Tab") {
      if (e.key === "Escape") e.preventDefault();
      setOpen(false);
      btn.current?.focus();
    }
  };

  const items: [string, string][] = [
    ["열기", `/teams/${id}`],
    ["관리", `/teams/${id}/manage`],
    ["나가기", `/teams/${id}/manage#leave`],
  ];
  return (
    <>
      <button
        ref={btn}
        type="button"
        className="app-team-more"
        aria-label={`${name} 메뉴`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        onKeyDown={(e) => e.key === "ArrowDown" && (e.preventDefault(), setOpen(true))}
      >
        <MoreHorizontal size={16} aria-hidden />
      </button>
      {open && (
        <div ref={box} role="menu" aria-label={name} className="app-team-menu" onKeyDown={key}>
          {items.map(([label, href]) => (
            <Link key={label} href={href} role="menuitem" tabIndex={-1} onClick={() => setOpen(false)}>
              {label}
            </Link>
          ))}
          {owner && (
            <button type="button" role="menuitem" tabIndex={-1} onClick={() => (setOpen(false), setRename(true))}>
              이름 바꾸기
            </button>
          )}
        </div>
      )}
      {rename && <Rename id={id} name={name} description={description} onClose={() => (setRename(false), btn.current?.focus())} />}
    </>
  );
}

/** 모둠 이름만 바꾼다. 탐구 주제는 지금 것을 그대로 보낸다 (app/people.ts renameTeam 이 둘 다 받는다) */
function Rename({ id, name, description, onClose }: { id: number; name: string; description: string; onClose: () => void }) {
  const router = useRouter();
  const [state, act, pending] = useActionState(renameTeam.bind(null, id), undefined);
  useEffect(() => {
    if (state?.message) {
      onClose();
      router.refresh();
    }
  }, [state, onClose, router]);
  return (
    <Sheet title="모둠 이름 바꾸기" onClose={onClose}>
      <form action={act} className="form rename-form">
        <p>
          <label>
            이름
            <input name="name" defaultValue={state?.values?.name ?? name} required maxLength={50} autoFocus />
          </label>
        </p>
        <input type="hidden" name="description" value={description} />
        {state?.error && <p role="alert">{state.error}</p>}
        <p className="row">
          <button type="submit" className="btn-primary" disabled={pending}>바꾸기</button>
          <button type="button" onClick={onClose}>취소</button>
        </p>
      </form>
    </Sheet>
  );
}

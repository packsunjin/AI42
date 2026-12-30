"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { Bell, CircleHelp, CreditCard, LogOut, Route, Settings } from "lucide-react";
import Avatar from "./Avatar";
import { logout } from "@/app/actions";

const ITEMS = [
  { href: "/settings", label: "설정", Icon: Settings },
  { href: "/settings?s=notify", label: "알림 설정", Icon: Bell },
  { href: "/settings?s=plan", label: "요금제", Icon: CreditCard },
  { href: "/story", label: "내 탐구 흐름", Icon: Route },
  { href: "/help", label: "도움말", Icon: CircleHelp },
];

/** 내 계정 줄을 누르면 위에 뜨는 작은 메뉴 (폰은 서랍 아래에서 올라오는 판) */
export default function AccountMenu({ name, email }: { name: string; email: string }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const id = useId();
  const path = usePathname() ?? "";
  const here = path === "/settings" || path.startsWith("/me") || path === "/story";

  useEffect(() => setOpen(false), [path]);

  useEffect(() => {
    if (!open) return;
    items()[0]?.focus();
    const out = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    addEventListener("pointerdown", out);
    return () => removeEventListener("pointerdown", out);
  }, [open]);

  const items = () => [...(box.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? [])];

  function close(focus = true) {
    setOpen(false);
    if (focus) btn.current?.focus();
  }

  // 위아래 화살표로 옮기고 Esc 로 닫는다
  function key(e: React.KeyboardEvent) {
    const all = items();
    const i = all.indexOf(document.activeElement as HTMLElement);
    let n = -1;
    if (e.key === "ArrowDown") n = (i + 1) % all.length;
    else if (e.key === "ArrowUp") n = (i - 1 + all.length) % all.length;
    else if (e.key === "Home") n = 0;
    else if (e.key === "End") n = all.length - 1;
    else if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (e.key === "Tab") close(false);
    if (n >= 0) {
      e.preventDefault();
      all[n].focus();
    }
  }

  return (
    <div className="acct" ref={box}>
      {open && (
        <>
          <div className="acct-scrim" aria-hidden onClick={() => close()} />
          <div id={id} className="acct-menu" role="menu" aria-label="내 계정" onKeyDown={key}>
            <div className="acct-who">
              <strong>{name}</strong>
              <small>{email}</small>
            </div>
            {ITEMS.map(({ href, label, Icon }) => (
              <Link key={href} href={href} role="menuitem" tabIndex={-1} onClick={() => close(false)}>
                <Icon size={18} aria-hidden />
                {label}
              </Link>
            ))}
            <hr />
            <form action={logout}>
              <button type="submit" role="menuitem" tabIndex={-1} data-slot="acct">
                <LogOut size={18} aria-hidden />
                로그아웃
              </button>
            </form>
          </div>
        </>
      )}
      <button
        ref={btn}
        type="button"
        data-slot="acct"
        className="acct-btn"
        aria-label={`내 계정, ${name}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        data-on={here || undefined}
        aria-current={here ? "page" : undefined}
        title={name}
        onClick={() => setOpen(!open)}
        onKeyDown={(e) => {
          if (e.key === "ArrowUp" || e.key === "ArrowDown") {
            e.preventDefault();
            setOpen(true);
          }
        }}
      >
        <Avatar name={name} mark />
        <span>{name}</span>
      </button>
    </div>
  );
}

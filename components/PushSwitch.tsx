"use client";

import { useEffect, useState } from "react";

type State = "loading" | "none" | "ios" | "denied" | "off" | "on" | "busy";

const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const b64 = (a: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(a))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const json = { "content-type": "application/json" };

/** 이 기기로 폰 알림 받기 / 그만 받기. 글자리를 닫아 두어도 알림이 뜬다 (public/sw.js, lib/push.ts) */
export default function PushSwitch() {
  const [st, setSt] = useState<State>("loading");
  const [err, setErr] = useState("");

  useEffect(() => {
    (async () => {
      const shared = /(?:^|; )shared=1/.test(document.cookie);
      if (shared || !("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        const ua = navigator.userAgent;
        const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
        return setSt(!shared && ios ? "ios" : "none");
      }
      if (Notification.permission === "denied") return setSt("denied");
      const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
      if (!sub) return setSt("off");
      // 같은 기기에서 다른 사람이 켜 둔 것일 수 있어서 서버에 묻는다
      const r = await fetch(`/api/push?endpoint=${encodeURIComponent(sub.endpoint)}`);
      setSt(r.ok && (await r.json()).on ? "on" : "off");
    })().catch(() => setSt("off"));
  }, []);

  async function on() {
    setErr("");
    // 아이폰은 누른 바로 그때 물어야 한다
    const perm = await Notification.requestPermission();
    if (perm !== "granted") return setSt(perm === "denied" ? "denied" : "off");
    setSt("busy");
    try {
      const reg = await Promise.race([navigator.serviceWorker.ready, new Promise<never>((_, no) => setTimeout(() => no(new Error("앱이 아직 준비되지 않았어요. 새로고침한 뒤 다시 눌러 주세요.")), 10_000))]);
      const { key } = await (await fetch("/api/push")).json();
      let sub = await reg.pushManager.getSubscription();
      const old = sub?.options.applicationServerKey;
      if (sub && (!old || b64(old) !== key)) (await sub.unsubscribe(), (sub = null));
      sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) });
      const r = await fetch("/api/push", { method: "POST", headers: json, body: JSON.stringify({ sub: sub.toJSON() }) });
      if (!r.ok) throw new Error((await r.json().catch(() => null))?.error || "켜지 못했어요.");
      setSt("on");
    } catch (e) {
      setErr((e as Error).message || "켜지 못했어요. 잠시 뒤에 다시 해 주세요.");
      setSt("off");
    }
  }

  async function off() {
    setSt("busy");
    const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription().catch(() => null);
    if (sub) {
      await fetch("/api/push", { method: "DELETE", headers: json, body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => {});
      await sub.unsubscribe().catch(() => {});
    }
    setSt("off");
  }

  if (st === "loading" || st === "none") return null;
  // 알림 화면의 ui-list 안에 한 줄로 들어간다
  return (
    <li className="ui-row push-switch">
      <span className="ui-row-main">
        <span className="ui-row-title">이 기기로 폰 알림</span>
        {st === "ios" && <span className="ui-row-meta">홈 화면에 추가한 앱에서 켤 수 있어요</span>}
        {st === "denied" && <span className="ui-row-meta">브라우저 사이트 설정에서 알림을 허용하세요</span>}
        {err && (
          <span className="ui-row-meta acc-err" role="alert">
            {err}
          </span>
        )}
      </span>
      {st === "on" ? (
        <button type="button" className="btn-sm btn-quiet" onClick={off}>
          끄기
        </button>
      ) : st === "off" || st === "busy" ? (
        <button type="button" className="btn-sm" onClick={on} disabled={st === "busy"}>
          {st === "busy" ? "켜는 중…" : "켜기"}
        </button>
      ) : null}
    </li>
  );
}

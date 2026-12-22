"use client";

/**
 * 팀 실시간 연결(SSE)을 한 페이지에서 하나만 열고 여러 컴포넌트가 나눠 쓴다.
 * 늦게 붙은 컴포넌트도 이미 연결됐으면 "ready"를 바로 받는다.
 * 서버가 잠깐 없으면 브라우저는 다시 연결하기를 그만두므로, 여기서 다시 연다.
 */
type Fn = (ev: any) => void; // eslint-disable-line @typescript-eslint/no-explicit-any
type Entry = {
  es: EventSource;
  fns: Set<Fn>;
  errs: Set<() => void>;
  ready: boolean;
  last: Map<string, unknown>;
  wait: number;
  timer?: ReturnType<typeof setTimeout>;
};
const streams = new Map<string, Entry>();

export function streamUrl(teamId: number, docId?: number) {
  return `/api/teams/${teamId}/stream` + (docId ? `?doc=${docId}` : "");
}

function open(url: string, entry: Entry) {
  clearTimeout(entry.timer);
  entry.es?.close();
  entry.ready = false;
  const es = (entry.es = new EventSource(url));
  es.onmessage = (m) => {
    const ev = JSON.parse(m.data);
    if (ev.type === "ready") {
      entry.ready = true;
      entry.wait = 1000;
    }
    if (ev.type === "presence") entry.last.set("presence", ev); // 늦게 붙은 쪽을 위해 기억
    entry.fns.forEach((f) => f(ev));
    // 알림 종이 다시 세도록 (채팅·댓글·할 일이 바뀌었을 수 있음)
    if (["message", "comments", "suggestions", "docs", "members"].includes(ev.type)) window.dispatchEvent(new Event("modum:activity"));
  };
  es.onerror = () => {
    entry.ready = false;
    entry.errs.forEach((f) => f());
    if (es.readyState !== EventSource.CLOSED) return;
    entry.timer = setTimeout(() => open(url, entry), entry.wait);
    entry.wait = Math.min(entry.wait * 2, 30_000);
  };
}

let hiddenAt = 0;
if (typeof window !== "undefined") {
  const again = (all: boolean) => streams.forEach((e, url) => (all || e.es.readyState === EventSource.CLOSED) && open(url, e));
  window.addEventListener("online", () => again(true));
  // 휴대폰을 껐다 켜면 연결이 끊긴 줄도 모르고 있을 때가 있다
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") hiddenAt = Date.now();
    else if (hiddenAt) again(Date.now() - hiddenAt > 60_000);
  });
}

export function listen(url: string, fn: Fn, onError?: () => void): () => void {
  let e = streams.get(url);
  if (!e) {
    e = { es: null!, fns: new Set(), errs: new Set(), ready: false, last: new Map(), wait: 1000 };
    streams.set(url, e);
    open(url, e);
  }
  const entry = e;
  entry.fns.add(fn);
  if (onError) entry.errs.add(onError);
  if (entry.ready) {
    fn({ type: "ready" });
    const p = entry.last.get("presence");
    if (p) fn(p);
  }
  return () => {
    entry.fns.delete(fn);
    if (onError) entry.errs.delete(onError);
    if (entry.fns.size === 0) {
      clearTimeout(entry.timer);
      entry.es.close();
      streams.delete(url);
    }
  };
}

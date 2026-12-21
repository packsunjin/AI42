"use client";

/**
 * 팀 실시간 연결(SSE)을 한 페이지에서 하나만 열고 여러 컴포넌트가 나눠 쓴다.
 * 늦게 붙은 컴포넌트도 이미 연결됐으면 "ready"를 바로 받는다.
 */
type Fn = (ev: any) => void; // eslint-disable-line @typescript-eslint/no-explicit-any
type Entry = { es: EventSource; fns: Set<Fn>; errs: Set<() => void>; ready: boolean; last: Map<string, unknown> };
const streams = new Map<string, Entry>();

export function streamUrl(teamId: number, docId?: number) {
  return `/api/teams/${teamId}/stream` + (docId ? `?doc=${docId}` : "");
}

export function listen(url: string, fn: Fn, onError?: () => void): () => void {
  let e = streams.get(url);
  if (!e) {
    const es = new EventSource(url);
    const entry: Entry = { es, fns: new Set(), errs: new Set(), ready: false, last: new Map() };
    es.onmessage = (m) => {
      const ev = JSON.parse(m.data);
      if (ev.type === "ready") entry.ready = true;
      if (ev.type === "presence") entry.last.set("presence", ev); // 늦게 붙은 쪽을 위해 기억
      entry.fns.forEach((f) => f(ev));
      // 알림 종이 다시 세도록 (채팅·댓글·할 일이 바뀌었을 수 있음)
      if (["message", "comments", "suggestions", "docs", "members"].includes(ev.type))
        window.dispatchEvent(new Event("modum:activity"));
    };
    es.onerror = () => entry.errs.forEach((f) => f());
    streams.set(url, (e = entry));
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
      entry.es.close();
      streams.delete(url);
    }
  };
}

/*
 * 글자리 서비스 워커 (components/ServiceWorker.tsx 가 등록한다)
 * - 페이지: 늘 인터넷에서 먼저 받는다. 받은 페이지는 이 기기에 30개까지 남기고, 인터넷이 끊기면 남긴 것을 보여 준다.
 *   남긴 게 없으면 /offline. 로그인 화면이 열리면(로그아웃했거나 로그인이 풀림) 남긴 페이지를 지운다.
 * - /_next/static (내용이 바뀌면 이름도 바뀌는 파일), 글자리 AI 모델, 아이콘: 이 기기에 있으면 그것을 쓴다.
 * - 같이 쓰는 컴퓨터로 로그인하면 화면이 이 서비스 워커를 끄고 남긴 페이지를 지운다.
 * - 보내기(POST, PUT …)는 이 서비스 워커를 거치지 않고 바로 서버로 간다 (되는 브라우저에서만, 아래 addRoutes).
 *   거치면 화면을 닫거나 다른 페이지로 가는 순간 보낸 것(sendBeacon, keepalive)이 서버에 안 간다 (크롬에서 확인).
 */
const V = 2;
const PAGES = "geuljari-pages";
const SHELL = `geuljari-shell-${V}`;
const STATIC = "geuljari-static";
const AI = "geuljari-ai";

/** 끊겼을 때 보일 화면(로그인 안 한 모양)과 그 화면이 쓰는 파일을 남긴다. 새로 배포해도 맞게 서비스 워커가 깰 때마다 한 번 */
async function shell() {
  const res = await fetch(new Request("/offline", { credentials: "omit" }));
  if (!res.ok) throw new Error("offline " + res.status);
  const html = await res.clone().text();
  const c = await caches.open(SHELL);
  await Promise.all([c.put("/offline", res), c.add("/offline.js")]);
  const s = await caches.open(STATIC);
  const files = [...new Set(html.match(/\/_next\/static\/[^"'\s\\)]+/g) ?? [])];
  await Promise.all(files.map((f) => s.match(f).then((hit) => hit || s.add(f)).catch(() => {})));
}
let fresh = false;

// 받기(GET)가 아닌 요청은 서비스 워커를 깨우지도 않고 바로 인터넷으로
const direct = (e) =>
  e.addRoutes
    ? e.addRoutes({ condition: { not: { requestMethod: "GET" } }, source: "network" }).catch(() =>
        e.addRoutes(["POST", "PUT", "PATCH", "DELETE"].map((m) => ({ condition: { requestMethod: m }, source: "network" }))).catch(() => {}),
      )
    : Promise.resolve();

self.addEventListener("install", (e) => {
  e.waitUntil(Promise.all([direct(e), shell()]).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((ks) => Promise.all(ks.filter((k) => k.startsWith("geuljari-shell-") && k !== SHELL).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

/** 먼저 넣은 것부터 지워서 max 개만 남긴다 */
async function trim(name, max) {
  const c = await caches.open(name);
  const ks = await c.keys();
  await Promise.all(ks.slice(0, Math.max(0, ks.length - max)).map((k) => c.delete(k)));
}

async function page(e) {
  const req = e.request;
  const path = new URL(req.url).pathname;
  try {
    const res = await fetch(req);
    if (!fresh) (fresh = true), e.waitUntil(shell().catch(() => (fresh = false)));
    if (path === "/login" && res.ok) e.waitUntil(caches.delete(PAGES));
    else if (res.ok && res.type === "basic" && !/^\/(signup|offline|search)/.test(path)) {
      const copy = res.clone();
      e.waitUntil(caches.open(PAGES).then((c) => c.put(req.url, copy)).then(() => trim(PAGES, 30)));
    }
    return res;
  } catch {
    return (await caches.match(req.url, { cacheName: PAGES })) || (await caches.match("/offline", { cacheName: SHELL })) || Response.error();
  }
}

async function kept(e, name, max) {
  const hit = await caches.match(e.request, { cacheName: name });
  if (hit) return hit;
  const res = await fetch(e.request);
  if (res.ok && res.type === "basic") {
    const copy = res.clone();
    e.waitUntil(caches.open(name).then((c) => c.put(e.request, copy)).then(() => max && trim(name, max)));
  }
  return res;
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const u = new URL(req.url);
  if (req.method !== "GET" || u.origin !== location.origin || req.headers.has("range")) return;
  if (req.mode === "navigate") return e.respondWith(page(e));
  if (u.pathname.startsWith("/_next/static/")) return e.respondWith(kept(e, STATIC, 400));
  if (u.pathname.startsWith("/ai/")) return e.respondWith(kept(e, AI, 2));
  if (/^\/(icon[\w.-]*|manifest\.webmanifest|offline\.js)$/.test(u.pathname)) return e.respondWith(kept(e, SHELL, 0));
});

/* 폰 알림 (lib/push.ts 가 보낸다). 누르면 그 알림이 가리키는 화면을 연다 */
self.addEventListener("push", (e) => {
  let d = {};
  try {
    d = e.data ? e.data.json() : {};
  } catch {}
  const opts = { body: d.body || "새 알림이 있어요.", icon: "/icon-192.png", lang: "ko", data: { url: d.url || "/notifications" } };
  if (d.tag) Object.assign(opts, { tag: d.tag, renotify: true });
  e.waitUntil(self.registration.showNotification(d.title || "글자리", opts));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || "/notifications", location.origin).href;
  e.waitUntil(
    (async () => {
      const w = (await clients.matchAll({ type: "window", includeUncontrolled: true })).find((c) => new URL(c.url).origin === location.origin);
      if (!w) return clients.openWindow(url);
      await w.focus().catch(() => {}); // 앞으로 못 가져와도 화면은 바꾼다
      return w.navigate(url).catch(() => clients.openWindow(url));
    })(),
  );
});

// 브라우저가 받는 주소를 바꾸면 다시 적는다
self.addEventListener("pushsubscriptionchange", (e) => {
  const key = e.oldSubscription?.options?.applicationServerKey;
  if (!key) return;
  e.waitUntil(
    self.registration.pushManager
      .subscribe({ userVisibleOnly: true, applicationServerKey: key })
      .then((s) => fetch("/api/push", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sub: s.toJSON() }) })),
  );
});

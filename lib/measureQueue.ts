// 실험 일지: 인터넷이 끊겼을 때 적은 줄을 이 기기(IndexedDB)에 모아 두었다가, 다시 이어지면 보낸다. 화면에서만 쓴다.
// 사진도 같이 둔다 (줄인 뒤라 한 장에 수백 KB). 서버는 key 로 같은 줄을 두 번 넣지 않는다 (lib/labLog.ts)

export type Pending = {
  key: string;
  docId: number;
  teamId: number;
  body: { at: string; memo: string; value: string; unit: string; trials: string };
  photo?: { name: string; blob?: Blob }; // 사진을 올리고 나면 blob 을 뺀다 (다시 보낼 때 두 번 올리지 않게)
};

const DB = "geuljari-lab";
const STORE = "queue";

function open(): Promise<IDBDatabase> {
  return new Promise((ok, no) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: "key" });
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
}

async function run<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((ok, no) => {
    const t = db.transaction(STORE, mode);
    const r = f(t.objectStore(STORE));
    t.oncomplete = () => (db.close(), ok(r.result));
    t.onerror = () => (db.close(), no(t.error));
  });
}

export const newKey = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
export const queue = (p: Pending) => run("readwrite", (s) => s.put(p)).then(() => undefined);
export const drop = (key: string) => run("readwrite", (s) => s.delete(key)).then(() => undefined);
export const waiting = (docId: number) => run<Pending[]>("readonly", (s) => s.getAll()).then((l) => l.filter((p) => p.docId === docId), () => [] as Pending[]);

/** 끊긴 탓인지 (서버가 거절한 것과 다르게): fetch 가 던졌거나, 이 기기가 끊겼다고 알거나 */
export const offline = (err: unknown) => (typeof navigator !== "undefined" && !navigator.onLine) || err instanceof TypeError;

/** 한 줄 보내기: 사진을 먼저 올리고, 줄을 적는다. 서버가 거절하면 Error(서버 말), 끊기면 TypeError */
export async function send(p: Pending, stored = false): Promise<{ notes: unknown[] }> {
  if (p.photo?.blob) {
    const form = new FormData();
    form.append("file", new File([p.photo.blob], p.photo.name, { type: p.photo.blob.type || "image/jpeg" }));
    const up = await fetch(`/api/teams/${p.teamId}/files`, { method: "POST", body: form });
    if (!up.ok) throw new Error((await up.json().catch(() => ({}))).error ?? "사진을 올리지 못했어요.");
    p.photo = { name: p.photo.name }; // 올렸으니 다시 보낼 때는 줄만
    if (stored) await queue(p).catch(() => {});
  }
  const r = await fetch(`/api/docs/${p.docId}/lab`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...p.body, photo: p.photo?.name ?? "", key: p.key }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? "적지 못했어요. 다시 눌러 주세요.");
  return j;
}

// 서버와 이 기기의 글을 견주는 순수 함수 (브라우저)
import * as Y from "yjs";

/** update 에서 server 에 없는 것만. 다 있으면 null */
export function missing(server: Uint8Array, update: Uint8Array): Uint8Array | null {
  const d = new Y.Doc();
  Y.applyUpdate(d, server);
  const out: Uint8Array[] = [];
  d.on("update", (u: Uint8Array) => out.push(u));
  Y.applyUpdate(d, update);
  d.destroy();
  return out.length ? Y.mergeUpdates(out) : null;
}

/** 문서에서 mine 이 쓴 것과 지운 것만 (서버에 이미 있는 것은 빼고) */
export function ownPart(doc: Y.Doc, server: Uint8Array, mine: ReadonlySet<number>): Uint8Array {
  const have = Y.decodeStateVector(Y.encodeStateVectorFromUpdate(server));
  const from = new Map([...doc.store.clients.keys()].map((c) => [c, mine.has(c) ? (have.get(c) ?? 0) : Y.getState(doc.store, c)]));
  return Y.encodeStateAsUpdate(doc, Y.encodeStateVector(from));
}

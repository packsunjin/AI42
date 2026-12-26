// Yjs 업데이트(바이너리)를 JSON으로 주고받기 위한 base64 변환. 브라우저와 서버 둘 다에서 쓴다.
export function toB64(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

export function fromB64(s: string): Uint8Array {
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}

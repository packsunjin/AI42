"use client";

/** 앱 안의 브라우저. 화면에서 만든 파일을 저장하지 못한다 */
const IN_APP = /KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|\bLine\/|DaumApps|; wv\)/i;

/** 파일 이름에 못 쓰는 글자를 뺀다 */
export const fileName = (s: string, ext: string) => `${s.replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "글자리"}.${ext}`;

/** 화면에서 만든 파일을 기기에 저장한다 */
export async function saveFile(blob: Blob, name: string) {
  const ua = navigator.userAgent;
  if (IN_APP.test(ua) || (navigator as { standalone?: boolean }).standalone) {
    const res = await fetch("/api/dl", { method: "POST", headers: { "X-Name": encodeURIComponent(name), "Content-Type": "application/octet-stream" }, body: blob });
    const out = await res.json().catch(() => null);
    if (!res.ok) throw new Error(out?.error ?? "파일을 저장하지 못했어요. 다시 해 주세요.");
    const url = location.origin + out.url;
    // 카카오톡은 기본 브라우저로 넘겨야 확실히 저장된다
    location.href = /KAKAOTALK/i.test(ua) ? `kakaotalk://web/openExternal?url=${encodeURIComponent(url)}` : url;
    return;
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}

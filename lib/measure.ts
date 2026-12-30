// 실험 일지의 "3번 재기"와 타이머 (화면과 서버가 같이 쓴다. 순수 함수)

/** "1,2" "1.2" " 1.2 " → 1.2. 숫자가 아니면 null */
export function num(s: string): number | null {
  const t = s.trim().replace(",", ".");
  return /^[-+]?\d+(\.\d+)?$/.test(t) ? Number(t) : null;
}

/** 적은 값 중 가장 긴 소수 자리 (평균은 한 자리 더) */
const places = (xs: string[]) => Math.max(0, ...xs.map((x) => (x.trim().replace(",", ".").split(".")[1] ?? "").length));

export type Stats = { n: number; mean: string; spread: string } | null;

/** 여러 번 잰 값 → 평균과 범위(가장 큰 값 - 가장 작은 값). 숫자가 둘부터 */
export function stats(trials: string[]): Stats {
  const ok = trials.filter((t) => num(t) !== null);
  if (ok.length < 2) return null;
  const xs = ok.map((t) => num(t)!);
  const d = Math.min(places(ok) + 1, 4);
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  return { n: xs.length, mean: mean.toFixed(d), spread: (Math.max(...xs) - Math.min(...xs)).toFixed(places(ok)) };
}

/** 저장할 때: 숫자만 쉼표로 "1.2,1.4,1.3" */
export const packTrials = (trials: string[]) =>
  trials
    .map((t) => num(t))
    .filter((x): x is number => x !== null)
    .slice(0, 10)
    .join(",");
export const unpackTrials = (s: string) => (s ? s.split(",").filter(Boolean) : []);

/** 초 → "1:05", "12:30", "1:02:03" */
export function clock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const p = (n: number) => String(n).padStart(2, "0");
  const h = Math.floor(s / 3600);
  return h ? `${h}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}` : `${Math.floor(s / 60)}:${p(s % 60)}`;
}

/** 사진을 찍은 때: 파일 시각이 이틀 안이면 그때, 아니면 지금 (오래된 사진을 고르면 지금으로) */
export function shotAt(lastModified: number, now = Date.now()): Date {
  return lastModified > 0 && lastModified <= now + 60_000 && now - lastModified < 2 * 864e5 ? new Date(lastModified) : new Date(now);
}

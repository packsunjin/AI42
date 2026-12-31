import type { Fix } from "./spell";

/** 고칠 곳을 글 바꾸기로: 같은 앞뒤는 두고 다른 곳만 바꾼다 (쓴 사람 색이 덜 바뀌게) */
export function editsOf(fixes: Fix[]): [number, number, string][] {
  return fixes.map((f) => {
    let a = 0, z = 0;
    while (a < f.from.length && a < f.to.length && f.from[a] === f.to[a]) a++;
    while (z < f.from.length - a && z < f.to.length - a && f.from[f.from.length - 1 - z] === f.to[f.to.length - 1 - z]) z++;
    return [f.start + a, f.end - z, f.to.slice(a, f.to.length - z)];
  });
}

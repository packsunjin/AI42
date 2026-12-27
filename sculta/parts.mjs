// 원고지 도시의 부품을 Sculta(npm sculta-3d)로 만든다: 글자마다 하나, 바닥, 행성, 고리, 별, 막대
// 글자는 Pretendard 굵은 글꼴의 윤곽을 다각형으로 펴서 세우고 두께를 준다 (Sculta 글꼴은 영어 대문자만 있다)
// 사용: 프로젝트 폴더에서 npm i --no-save three@0.171 opentype.js@1 한 뒤
//   node sculta/parts.mjs     (sculta/out/city.sculta 를 쓰고 Sculta로 sculta/out/city.glb)
//   node sculta/shoot.mjs     (three.js로 찍어 sculta/wide, sculta/end 에 장마다 사진)
//   ./sculta/film.sh all      (빛 번짐을 더해 public/intro 로)
import opentype from "opentype.js";
import fs from "node:fs";
import { spawnSync } from "node:child_process";
import { TEXT, part } from "./text.mjs";

const here = new URL(".", import.meta.url).pathname;
const font = opentype.parse(fs.readFileSync(here + "../node_modules/pretendard/dist/public/static/Pretendard-Bold.otf").buffer);
const area = (p) => p.reduce((s, [x, y], i) => { const [u, v] = p[(i + 1) % p.length]; return s + x * v - u * y; }, 0) / 2;
const inside = ([x, y], p) => {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [a, b] = p[i], [u, v] = p[j];
    if (b > y !== v > y && x < ((u - a) * (y - b)) / (v - b) + a) c = !c;
  }
  return c;
};

// 너무 짧은 토막은 합친다: 모서리를 둥글게(bevel) 깎을 때 짧은 토막이 깎는 폭을 줄인다
const MIN = 0.024;
function even(p) {
  const out = [p[0]];
  for (const q of p.slice(1)) { const r = out[out.length - 1]; if (Math.hypot(q[0] - r[0], q[1] - r[1]) >= MIN) out.push(q); }
  while (out.length > 3) { const [a, b] = [out[out.length - 1], out[0]]; if (Math.hypot(a[0] - b[0], a[1] - b[1]) >= MIN) break; out.pop(); }
  return out;
}

// 글자 크기: 블렌더처럼 글꼴의 윗줄~아랫줄 높이가 1
const EM = font.unitsPerEm / (font.ascender - font.descender);

/** 글자 윤곽 → [바깥 다각형, 구멍들][] (곡선은 6토막, 바닥은 0, 가운데는 0) */
function outline(ch) {
  const g = font.charToGlyph(ch), cs = [];
  let cur, px = 0, py = 0;
  for (const c of g.getPath(0, 0, EM).commands) {
    if (c.type === "M") cs.push((cur = [[c.x, -c.y]]));
    else if (c.type === "L") cur.push([c.x, -c.y]);
    else if (c.type === "C" || c.type === "Q")
      for (let i = 1; i <= 6; i++) {
        const t = i / 6, s = 1 - t;
        cur.push(c.type === "C"
          ? [s * s * s * px + 3 * s * s * t * c.x1 + 3 * s * t * t * c.x2 + t * t * t * c.x, -(s * s * s * py + 3 * s * s * t * c.y1 + 3 * s * t * t * c.y2 + t * t * t * c.y)]
          : [s * s * px + 2 * s * t * c.x1 + t * t * c.x, -(s * s * py + 2 * s * t * c.y1 + t * t * c.y)]);
      }
    if (c.type !== "Z") (px = c.x), (py = c.y);
  }
  const ps = cs.map(even).filter((p) => p.length > 2);
  const low = Math.min(...ps.flat().map((q) => q[1])), mid = (g.advanceWidth / font.unitsPerEm) * EM / 2;
  const at = ps.map((p) => p.map(([x, y]) => [x - mid, y - low]));
  // 다른 윤곽 안에 몇 번 들어가 있나: 짝수면 바깥, 홀수면 구멍
  const depth = at.map((p, i) => at.filter((o, j) => j !== i && inside(p[0], o)).length);
  return at.flatMap((p, i) => depth[i] % 2 ? [] : [[area(p) < 0 ? p.reverse() : p,
    at.filter((h, j) => depth[j] === depth[i] + 1 && inside(h[0], p)).map((h) => (area(h) > 0 ? h.reverse() : h))]]);
}
const pts = (p) => "[" + p.map(([x, y]) => `(${+x.toFixed(4)},${+y.toFixed(4)})`).join(",") + "]";

// 앞뒷면 테두리(구멍 테두리도)를 1cm 둥글게 깎는다. 뾰족한 모서리가 있으면 Sculta가 폭을 줄인다
const RIM = " | bevel(between(front, sides), 0.01, segs=2) | bevel(between(back, sides), 0.01, segs=2)";
const chars = [...new Set(TEXT.join("").replace(/ /g, ""))];
const lines = chars.map((ch) => `${part(ch)} = union([${outline(ch).map(([o, hs]) =>
  `extrude2d(${pts(o)}, -0.075, 0.075${hs.length ? ", holes=[" + hs.map(pts).join(",") + "]" : ""}, plane="xz")${RIM}`).join(", ")}])`);
lines.push(
  "floor = box(300, 190, 0.02) | move(0, 60, -0.01)", // 원고지: 윗면이 z=0
  "planet = sphere(1, segs=96, rings=48) | smooth(35)", // 행성·대기·별은 반지름 1, 고리·막대도 1 (film.js 가 키운다)
  "star = sphere(1, segs=16, rings=10) | smooth(35)",
  "ring = cyl(2.2, 0.002, segs=96)", // 고리는 얇은 원판 (film.js 가 1.32~2.05 만 보이게 칠한다)
  "rod = cyl(1, 1, segs=8) | smooth(35)", // 가운데가 0, 높이 1
);
fs.mkdirSync(here + "out", { recursive: true });
fs.writeFileSync(here + "out/city.sculta", lines.join("\n") + "\n");
const run = spawnSync("npx", ["-y", "sculta-3d@0.5.1", "eval", "--scene", "--json", "--out", here + "out/city.glb", here + "out/city.sculta"], { encoding: "utf8", maxBuffer: 1 << 28 });
const { ok, error, warnings = [] } = JSON.parse(run.stdout || "{}");
if (!ok) throw new Error("Sculta: " + (error ?? run.stderr));
const narrow = warnings.filter((w) => w.includes("bevel")).length;
for (const w of warnings) if (!w.includes("bevel")) console.log("  Sculta:", w);
if (narrow) console.log("  Sculta: 뾰족한 데가 있어 테두리를 덜 깎은 윤곽", narrow, "개");
console.log(chars.length, "글자 +5 부품 →", here + "out/city.glb", fs.statSync(here + "out/city.glb").size, "bytes");

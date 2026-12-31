// film.html(three.js 장면)을 크롬에서 열어 한 장씩 찍는다: sculta/wide/0000~0191.png (8초 한 바퀴), sculta/end/0020.png
// 사용: node sculta/shoot.mjs [all|wide|end] [시작 끝]   (이미 찍은 장은 건너뛴다)
import { createRequire } from "node:module";
import fs from "node:fs";
const { chromium } = createRequire(import.meta.url)("playwright");
const here = new URL(".", import.meta.url).pathname;
const [kind = "all", a = 0, b = 192] = process.argv.slice(2);
const MIME = { js: "text/javascript", mjs: "text/javascript", html: "text/html", glb: "model/gltf-binary" };

// 그래픽 카드가 없어도 크롬의 소프트웨어 WebGL(SwiftShader)로 그린다
const br = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await br.newPage();
page.on("console", (m) => console.log("  [film]", m.text()));
page.on("pageerror", (e) => console.log("  [film error]", e.message));
await page.route("http://film/**", (r) => {
  const p = decodeURIComponent(new URL(r.request().url()).pathname);
  const file = p.startsWith("/three/") ? here + "../node_modules" + p : here + p.slice(1);
  r.fulfill({ body: fs.readFileSync(file), contentType: MIME[file.split(".").pop()] ?? "application/octet-stream" });
});
await page.goto("http://film/film.html");
await page.waitForFunction(() => window.shot);

async function run(k, from, to) {
  fs.mkdirSync(here + k, { recursive: true });
  for (let f = from; f < to; f++) {
    const out = `${here}${k}/${String(f).padStart(4, "0")}.png`;
    if (fs.existsSync(out)) continue;
    const t = Date.now();
    const png = await page.evaluate(([k, f]) => window.shot(k, f), [k, f]);
    fs.writeFileSync(out, Buffer.from(png.split(",")[1], "base64"));
    console.log(k, f, Date.now() - t, "ms");
  }
}
if (kind !== "end") await run("wide", +a, +b);
if (kind !== "wide") await run("end", 20, 21);
await br.close();

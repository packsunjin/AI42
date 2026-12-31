// 원고지 도시를 three.js로 찍는다. 부품(글자, 바닥, 행성, 고리, 별, 막대)은 Sculta가 만든 out/city.glb (parts.mjs)
// 배치·재질·빛·카메라는 예전 블렌더 장면 그대로. shoot.mjs 가 window.shot(kind, f) 로 한 장씩 찍는다
//   wide: 첫 장면 영상. 192장에 카메라가 원고지 한 바퀴(8줄)를 가서, 마지막 장 다음이 첫 장과 이어진다
//   end: 마지막 장면 사진. 높이서 행성 지평선을 본다
// 빛은 실제 밝기 그대로 모아 그리고(HalfFloat), 마지막에 블렌더와 같은 AgX Punchy 로 화면 색을 만든다
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { TEXT, part } from "/text.mjs";

const N = 192, GAP = 1.9, ROWS = 8, LOOP = GAP * ROWS, HALF = 26;
const C = (h) => new THREE.Color(h); // sRGB 를 선형으로
const TEAM = ["#ff3d85", "#ffa612", "#0fc98f", "#2f6dff"].map(C), FOG = C("#15144f"), LINE = C("#5b7dff");
const KIND = {
  wide: { w: 1440, h: 810, cam: [-2.2, -7, 2.5], look: [1.2, 7, 3.35], lens: 27, cx: -2, planet: [74, 210, 50, 40], sun: [-0.8, 0.12, 0.58], ring: true,
    con: [[-13, 30, 12.5], [-6, 30, 16.5], [0, 31, 11.5], [5, 30, 17], [-20, 31, 15.5], [-7, 30, 8.6]], edg: [[0, 1], [1, 2], [2, 3], [0, 4], [2, 5], [0, 5]] },
  end: { w: 1920, h: 1080, cam: [0, -7, 7.2], look: [0, 7, 6.6], lens: 24, cx: 0, planet: [0, 230, -34, 98], sun: [0.12, 0.5, 0.86], ring: false,
    con: [[-26, 40, 24], [-14, 40, 30], [-3, 40, 25], [9, 40, 32], [22, 40, 26], [-9, 40, 19], [14, 40, 20]], edg: [[0, 1], [1, 2], [2, 3], [3, 4], [2, 5], [2, 6], [0, 5], [6, 4]] },
};

// 파이썬 random.seed(n) 과 같은 수를 내는 MT19937 (블렌더 때와 같은 도시가 나온다)
function pyRandom(s) {
  const mt = new Uint32Array(624), step = (a) => (a + 1 >= 624 ? (mt[0] = mt[623], 1) : a + 1);
  mt[0] = 19650218;
  for (let k = 1; k < 624; k++) mt[k] = Math.imul(1812433253, mt[k - 1] ^ (mt[k - 1] >>> 30)) + k;
  let a = 1, i = 624;
  for (let k = 624; k; k--) (mt[a] = (mt[a] ^ Math.imul(mt[a - 1] ^ (mt[a - 1] >>> 30), 1664525)) + s), (a = step(a));
  for (let k = 623; k; k--) (mt[a] = (mt[a] ^ Math.imul(mt[a - 1] ^ (mt[a - 1] >>> 30), 1566083941)) - a), (a = step(a));
  mt[0] = 0x80000000;
  const u32 = () => {
    if (i >= 624) {
      for (let k = 0; k < 624; k++) { const y = (mt[k] & 0x80000000) | (mt[(k + 1) % 624] & 0x7fffffff); mt[k] = mt[(k + 397) % 624] ^ (y >>> 1) ^ (y & 1 ? 0x9908b0df : 0); }
      i = 0;
    }
    let y = mt[i++];
    y ^= y >>> 11; y ^= (y << 7) & 0x9d2c5680; y ^= (y << 15) & 0xefc60000; y ^= y >>> 18;
    return y >>> 0;
  };
  const below = (n) => { const k = 32 - Math.clz32(n); let r; do r = u32() >>> (32 - k); while (r >= n); return r; };
  return { random: () => ((u32() >>> 5) * 67108864 + (u32() >>> 6)) / 9007199254740992, randint: (a, b) => a + below(b - a + 1), randrange: below };
}

/** 글자 자리: 줄마다 문장을 되풀이하고, 몇 글자씩 쓴 사람(색)이 바뀐다. 몇 글자는 떠올라 별이 된다 */
function layout(cx) {
  const { random: rnd, randint: int, randrange } = pyRandom(7), city = [], rise = [];
  for (let r = 0; r < ROWS; r++) {
    const t = (TEXT[r] + " ").repeat(3), off = int(0, 9);
    let who = randrange(4), left = int(3, 7);
    for (let c = -HALF; c <= HALF; c++) {
      const ch = t[(c + HALF + off) % t.length];
      left--;
      if (ch === " ") { if (left <= 0) (who = (who + int(1, 3)) % 4), (left = int(4, 9)); continue; }
      if (rnd() < 0.16) continue;
      const lit = rnd(), pw = lit > 0.72 ? 1.9 : lit > 0.4 ? 0.7 : 0.09;
      const up = rnd() < 0.075 && Math.abs(c - cx) > 2, ph = rnd();
      for (let k = -1; k < 5; k++) {
        const y = r * GAP + k * LOOP;
        if (y > 68 || y < -8 || Math.abs(c) > 8 + y * 0.72 + 4) continue;
        city.push({ ch, x: c, y, who, pw });
        if (up) rise.push({ ch, x: c, y, who, pw: 2.6, ph });
      }
    }
  }
  return { city, rise };
}

const GLSL = `
float h3(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
// 여러 겹 잡음. 한 점(fw)보다 잘게 들어가는 겹은 평균으로 바꾼다 (자글거리지 않게)
float fbm(vec3 p, int oct, float rough, float fw) { float s = 0., a = 1., t = 0., f = 1.;
  for (int i = 0; i < 9; i++) { if (i >= oct) break; s += a * mix(.5, noise(p * f), clamp(2. - fw * f, 0., 1.)); t += a; a *= rough; f *= 2.03; }
  return s / t; }
float fogf(float d, float far) { return 1. - exp(-pow(d / far, 2.)); }
`;
const VS = `varying vec3 vP, vN, vW;
void main() { vP = position; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`;
const shader = (fs, uniforms = {}, o = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: GLSL + "varying vec3 vP, vN, vW;\n" + fs, uniforms, ...o });
const U = (v) => ({ value: v });

// ---- 글자: 앞면이 빛나고 아래로 갈수록 더 탄다. 카메라와 같이 가는 넓은 빛 둘이 옆면과 윗면을 비추고, 겉칠에 하늘이 비친다 ----
const letterMat = (side) => new THREE.ShaderMaterial({
  side, uniforms: { l1: U(new THREE.Vector3()), l2: U(new THREE.Vector3()), lc1: U(C("#a9b8ff")), lc2: U(C("#8f7bff")), fogC: U(FOG), lineC: U(LINE) },
  vertexShader: `attribute vec3 tint; attribute float power, up; varying vec3 vN, vW, vT; varying float vPw, vU;
void main() { mat4 m = modelMatrix * instanceMatrix; vec4 w = m * vec4(position, 1.); vW = w.xyz; vN = mat3(m) * normal; vT = tint; vPw = power; vU = up;
  gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: GLSL + `uniform vec3 l1, l2, lc1, lc2, fogC, lineC; varying vec3 vN, vW, vT; varying float vPw, vU;
void main() {
  vec3 n = normalize(vN), v = normalize(cameraPosition - vW), r = reflect(-v, n);
  float grad = .22 + 2.1 * pow(1. - vU, 2.2), face = smoothstep(.75, .85, -n.y);
  vec3 col = vT * vPw * (face * (.95 + grad * .6) + grad * .22);
  col += vT * (lc1 * .15 * max(dot(n, normalize(l1 - vW)), 0.) + lc2 * .05 * max(dot(n, normalize(l2 - vW)), 0.));
  col += (.04 + .96 * pow(1. - max(dot(n, v), 0.), 5.)) * (r.z > 0. ? fogC * (.1 + .9 * exp(-7. * r.z)) : fogC * .3 + lineC * .02);
  gl_FragColor = vec4(mix(col, fogC, fogf(distance(vW, cameraPosition), 34.)), 1.);
}`,
});

// ---- 원고지: 어두운 거울(비친 글자는 흐리게, 비스듬할수록 많이) 위에 빛나는 칸 ----
const paperMat = shader(`uniform vec3 fogC, lineC; uniform sampler2D refl; uniform vec2 res;
float line(float v, float period, float at, float w) {
  float f = mod(v - at, period), d = min(f, period - f), aa = fwidth(v) * .8 + 1e-5;
  return min(clamp((w - d) / aa + .5, 0., 1.), 2. * w / aa); }
void main() {
  float fy = mod(vW.y + .5, ${GAP.toFixed(1)});
  float grid = max(line(vW.x, 1., .5, .014) * step(fy, 1.), max(line(vW.y, ${GAP.toFixed(1)}, -.5, .014), line(vW.y, ${GAP.toFixed(1)}, .5, .014)));
  float F = .04 + .96 * pow(1. - normalize(cameraPosition - vW).z, 5.);
  vec3 col = vec3(.012, .013, .05) * .4 + texture2D(refl, gl_FragCoord.xy / res).rgb * F + lineC * grid * .62;
  gl_FragColor = vec4(mix(col, fogC, fogf(distance(vW, cameraPosition), 40.)), 1.);
}`, { fogC: U(FOG), lineC: U(LINE), refl: U(null), res: U(new THREE.Vector2()) });

// ---- 하늘: 지평선 쪽이 밝은 남색, 성운, 별 두 겹. 바닥에 비친 하늘은 위아래를 뒤집어 (flip) ----
const skyMat = shader(`uniform vec3 fogC, nebC, starC; uniform float flip;
vec3 stars(vec3 p, float cut, float br) {
  vec3 c = floor(p), fp = c + .2 + .6 * vec3(h3(c + 3.1), h3(c + 5.7), h3(c + 7.3));
  float d = length(p - fp), r = h3(c + 11.9) * cut * 4., aa = fwidth(d) + 1e-5;
  return starC * br * step(.7, h3(c + 1.3)) * clamp((r - d) / aa + .5, 0., 1.) * min(1., r * r / (aa * aa) * 2.); }
void main() {
  vec3 d = normalize(vW - cameraPosition); d.z *= flip;
  float hor = exp(-7. * max(d.z, 0.)), neb = pow(max((fbm(d * 2.3 + .8 * noise(d * 2.3 + 4.), 7, .5, 0.) - .46) * 3.4, 0.), 1.6);
  gl_FragColor = vec4(fogC * (.10 + .9 * hor) + nebC * neb * .16 + stars(d * 210., .035, 1.4) + stars(d * 90., .022, 3.2), 1.);
}`, { fogC: U(FOG), nebC: U(C("#4b35c9")), starC: U(C("#dfe6ff")), flip: U(1) }, { side: THREE.BackSide, depthWrite: false });

// ---- 행성: 띠 무늬 가스 행성, 해 쪽 가장자리가 푸르게. 대기는 가장자리에만 (껍질 뒷면이 어두운 쪽 테두리). 고리는 잔줄무늬 ----
const planetMats = (sun) => [shader(`uniform vec3 sun, c0, c1, c2, c3, rimC; uniform mat3 rot;
vec3 ramp(float x) { return x < .5 ? mix(c0, c1, clamp((x - .36) / .14, 0., 1.)) : x < .6 ? mix(c1, c2, (x - .5) / .1) : mix(c2, c3, clamp((x - .6) / .1, 0., 1.)); }
void main() {
  vec3 n = normalize(vN), v = normalize(cameraPosition - vW), q = rot * (vP * vec3(.9, .9, 5.5)) * 1.6;
  float lam = max(dot(n, sun) + .12, 0.), fc = max(dot(n, v), 0.), fw = length(fwidth(q));
  float x = fbm(q + 2.2 * (vec3(noise(q + 5.2), noise(q + 1.3), noise(q + 9.1)) - .5), 9, .62, fw);
  gl_FragColor = vec4(ramp(x) * pow(lam, 1.5) + rimC * pow(1. - fc, 4.) * lam * 5., 1.);
}`, { sun: U(sun), c0: U(C("#0c0f45")), c1: U(C("#3b35c4")), c2: U(C("#8a5cff")), c3: U(C("#ffb3dc")), rimC: U(C("#8fb0ff")),
  rot: U(new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.3, 0.35, 0, "ZYX")))) }),
shader(`uniform vec3 sun, atmoC;
void main() {
  vec3 n = normalize(vN) * (gl_FrontFacing ? 1. : -1.), v = normalize(cameraPosition - vW);
  float lam = max(dot(n, sun) + .12, 0.), fc = max(dot(n, v), 0.);
  gl_FragColor = vec4(atmoC * min(pow(fc / .29, 2.6), 1.) * pow(1. - fc, 5.) * lam * 7., 1.);
}`, { sun: U(sun), atmoC: U(C("#5f86ff")) }, { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })];
const ringMat = shader(`uniform vec3 ringC;
void main() {
  float rr = length(vP.xy), aa = fwidth(rr) + 1e-6;
  float k = clamp((rr - 1.32) / aa + .5, 0., 1.) * clamp((2.05 - rr) / aa + .5, 0., 1.) * max((fbm(vec3(rr * 83.2, 0., 0.), 6, .5, aa * 83.2) - .36) * 1.7, 0.);
  gl_FragColor = vec4(ringC * .85, k * .87);
}`, { ringC: U(C("#b9c4ff")) }, { transparent: true, side: THREE.DoubleSide, depthWrite: false });
// 떠오르는 글자 밑에 남는 빛: 위로 갈수록 짙다
const trailMat = (c) => shader(`uniform vec3 tc;
void main() { gl_FragColor = vec4(tc * 1.6, pow(clamp(vP.z + .5, 0., 1.), 2.5)); }`, { tc: U(c) }, { transparent: true, depthWrite: false });

// ---- 화면 전체에 한 번 그리는 단계: 흐리기, 마지막 색 ----
const FS = `varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`;
const blurMat = new THREE.ShaderMaterial({ vertexShader: FS, uniforms: { src: U(null), dir: U(new THREE.Vector2()), sigma: U(1) },
  fragmentShader: `uniform sampler2D src; uniform vec2 dir; uniform float sigma; varying vec2 vUv;
void main() { vec3 s = texture2D(src, vUv).rgb; float t = 1.;
  for (int i = 1; i <= 40; i++) { float x = float(i); if (x > sigma * 3.) break; float w = exp(-x * x / (2. * sigma * sigma));
    s += w * (texture2D(src, vUv + dir * x).rgb + texture2D(src, vUv - dir * x).rgb); t += 2. * w; }
  gl_FragColor = vec4(s / t, 1.); }` });
// AgX (three.js 것) 에 블렌더의 Punchy 모양을 넣는다: 로그 단계에서 거듭제곱 1.35(어두운 데가 더 어둡게), 채도 1.1 (블렌더 사진과 맞춰 본 값)
const finalMat = new THREE.ShaderMaterial({ vertexShader: FS, uniforms: { src: U(null) },
  fragmentShader: `#include <tonemapping_pars_fragment>
uniform sampler2D src; varying vec2 vUv;
vec3 punchy(vec3 c) {
  const mat3 inset = mat3(vec3(0.856627153315983, 0.137318972929847, 0.11189821299995), vec3(0.0951212405381588, 0.761241990602591, 0.0767994186031903), vec3(0.0482516061458583, 0.101439036467562, 0.811302368396859));
  const mat3 outset = mat3(vec3(1.1271005818144368, -0.1413297634984383, -0.14132976349843826), vec3(-0.11060664309660323, 1.157823702216272, -0.11060664309660294), vec3(-0.016493938717834573, -0.016493938717834257, 1.2519364065950405));
  c = inset * (LINEAR_SRGB_TO_LINEAR_REC2020 * c);
  c = pow(clamp((log2(max(c, 1e-10)) + 12.47393) / 16.5, 0., 1.), vec3(1.35));
  float l = dot(c, vec3(.2126, .7152, .0722)); c = agxDefaultContrastApprox(clamp(l + 1.1 * (c - l), 0., 1.));
  return clamp(LINEAR_REC2020_TO_LINEAR_SRGB * pow(max(outset * c, 0.), vec3(2.2)), 0., 1.);
}
void main() { gl_FragColor = vec4(punchy(texture2D(src, vUv).rgb), 1.);
  #include <colorspace_fragment>
}` });
const quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)));
quad.frustumCulled = false;
const qs = new THREE.Scene().add(quad), qc = new THREE.Camera();
const pass = (mat, to) => { quad.material = mat; renderer.setRenderTarget(to); renderer.render(qs, qc); };

// ---- 부품 불러오기 ----
const renderer = new THREE.WebGLRenderer({ preserveDrawingBuffer: true });
document.body.appendChild(renderer.domElement);
const glb = await new GLTFLoader().loadAsync("/out/city.glb");
const geo = {};
glb.scene.traverse((o) => { if (o.isMesh) geo[o.name] = o.geometry.rotateX(Math.PI / 2); }); // Sculta 는 Z가 위, GLB 는 Y가 위
for (const [k, g] of Object.entries(geo)) if (k.startsWith("g")) {
  g.computeBoundingBox(); const { min, max } = g.boundingBox, p = g.attributes.position;
  g.setAttribute("up", new THREE.BufferAttribute(Float32Array.from({ length: p.count }, (_, i) => (p.getZ(i) - min.z) / (max.z - min.z)), 1));
}

/** 장면 둘: 보이는 것(main)과 바닥에 비친 것(mirror: 글자, 떠오르는 빛, 하늘, 빛의 z를 뒤집는다) */
const built = {};
function build(kind) {
  const K = KIND[kind], { city, rise } = layout(K.cx), main = new THREE.Scene(), mirror = new THREE.Scene();
  const sun = new THREE.Vector3(...K.sun).normalize(), mats = { main: letterMat(THREE.FrontSide), mirror: letterMat(THREE.DoubleSide) };
  const skies = [main, mirror].map((s) => { const o = new THREE.Mesh(geo.planet, skyMat); o.scale.setScalar(900); o.renderOrder = -10; s.add(o); return o; });
  main.add(new THREE.Mesh(geo.floor, paperMat));
  // 같은 글자끼리 묶어 한 번에 그린다
  const sets = [];
  for (const [scene, flip] of [[main, false], [mirror, true]]) {
    const by = {};
    for (const l of [...city, ...rise]) (by[l.ch] ??= []).push(l);
    for (const [ch, ls] of Object.entries(by)) {
      const g = geo[part(ch)].clone(), m = new THREE.InstancedMesh(g, flip ? mats.mirror : mats.main, ls.length);
      g.setAttribute("tint", new THREE.InstancedBufferAttribute(Float32Array.from(ls.flatMap((l) => TEAM[l.who].toArray())), 3));
      g.setAttribute("power", new THREE.InstancedBufferAttribute(Float32Array.from(ls.map((l) => l.pw)), 1));
      m.frustumCulled = false; scene.add(m); sets.push({ m, ls, flip });
    }
  }
  const trails = [main, mirror].map((s, i) => rise.map((l) => { const t = new THREE.Mesh(geo.rod, trailMat(TEAM[l.who])); t.scale.z = i ? -1 : 1; s.add(t); return t; }));
  // 카메라와 같이 가는 하늘: 행성, 대기, 고리, 별자리. 바닥에는 안 비친다 (블렌더 때도 거친 바닥에 퍼져서 안 보였다)
  const fixed = new THREE.Group(), [px, py, pz, pr] = K.planet;
  for (const [j, mat] of planetMats(sun).entries()) { const o = new THREE.Mesh(geo.planet, mat); o.position.set(px, py, pz); o.scale.setScalar(pr * (j ? 1.045 : 1)); fixed.add(o); }
  if (K.ring) { const o = new THREE.Mesh(geo.ring, ringMat); o.position.set(px, py, pz); o.scale.setScalar(pr); o.rotation.set(THREE.MathUtils.degToRad(17), THREE.MathUtils.degToRad(-24), 0, "ZYX"); fixed.add(o); }
  K.con.forEach((c, j) => {
    const o = new THREE.Mesh(geo.star, new THREE.MeshBasicMaterial({ color: TEAM[j % 4].clone().multiplyScalar(0.45).addScalar(0.55).multiplyScalar(9) }));
    o.position.set(...c); o.scale.setScalar(0.13 + 0.07 * (j % 3 === 0)); fixed.add(o);
  });
  const thread = new THREE.MeshBasicMaterial({ color: C("#a9bcff").multiplyScalar(0.9), transparent: true, opacity: 0.55, depthWrite: false });
  for (const [a, b] of K.edg) {
    const A = new THREE.Vector3(...K.con[a]), B = new THREE.Vector3(...K.con[b]), d = B.clone().sub(A);
    const o = new THREE.Mesh(geo.rod, thread); o.position.copy(A).add(B).multiplyScalar(0.5);
    o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.clone().normalize()); o.scale.set(0.02, 0.02, d.length() - 1.1); fixed.add(o);
  }
  main.add(fixed);
  const camera = new THREE.PerspectiveCamera(THREE.MathUtils.radToDeg(2 * Math.atan(18 / K.lens / (K.w / K.h))), K.w / K.h, 0.05, 2000);
  camera.up.set(0, 0, 1);
  const rt = (w, h, samples = 0) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples });
  const t = { hdr: rt(K.w, K.h, 4), refl: rt(K.w, K.h, 4), blur: rt(K.w, K.h), soft: rt(K.w, K.h) };
  console.log(kind, "글자", city.length, "떠오르는 글자", rise.length);
  return (built[kind] = { K, main, mirror, mats, skies, sets, rise, trails, fixed, camera, t });
}

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1);
window.shot = (kind, f) => {
  const { K, main, mirror, mats, skies, sets, rise, trails, fixed, camera, t } = built[kind] ?? build(kind);
  const u = f / N, dy = LOOP * u;
  camera.position.set(K.cam[0], K.cam[1] + dy, K.cam[2]); camera.lookAt(K.look[0], K.look[1] + dy, K.look[2]);
  for (const s of skies) s.position.copy(camera.position);
  fixed.position.y = dy;
  mats.main.uniforms.l1.value.set(26, 26 + dy, 22); mats.main.uniforms.l2.value.set(-16, -10 + dy, 12);
  mats.mirror.uniforms.l1.value.set(26, 26 + dy, -22); mats.mirror.uniforms.l2.value.set(-16, -10 + dy, -12);
  // 떠오르는 글자: 한 바퀴에 한 번 올라가며 커졌다 작아지고 조금 돈다. 밑에는 빛이 남는다
  const fly = (l) => { const v = (u + l.ph) % 1; return { h: 11 * v ** 1.6, s: 0.94 * Math.min(1, v * 14) * (1 - v ** 3 * 0.75) * Math.min(1, (1 - v) * 9), rz: Math.sin(v * 6.28 + l.x) * 0.5 * v }; };
  for (const { m, ls, flip } of sets) {
    ls.forEach((l, i) => {
      let { h, s, rz } = l.ph === undefined ? { h: 0, s: 0.94, rz: 0 } : fly(l);
      if (l.ph === undefined && (l.y - dy > 52 || l.y - dy < -7.5)) s = 0; // 한 바퀴 뒤와 같은 장면이 되게 먼 글자는 숨긴다
      s = Math.max(s, 1e-4);
      m.setMatrixAt(i, M.compose(P.set(l.x, l.y, flip ? -h : h), Q.setFromAxisAngle(Z, rz), S.set(s, s, flip ? -s : s)));
    });
    m.instanceMatrix.needsUpdate = true;
  }
  trails.forEach((list, j) => rise.forEach((l, i) => {
    const { h, s } = fly(l), len = Math.max(0.001, Math.min(h, 3.2));
    list[i].visible = s > 0.05; list[i].position.set(l.x, l.y, (j ? -1 : 1) * (h - len / 2)); list[i].scale.set(0.008, 0.008, (j ? -1 : 1) * len);
  }));
  renderer.setPixelRatio(1); renderer.setSize(K.w, K.h, false);
  // 1) 바닥에 비친 장면을 그려서 흐린다 (옆으로 조금, 위아래로 더: 매끈하지 않은 거울에 비스듬히 비친 빛)
  skyMat.uniforms.flip.value = -1; renderer.setRenderTarget(t.refl); renderer.render(mirror, camera);
  Object.assign(blurMat.uniforms, { src: U(t.refl.texture), dir: U(new THREE.Vector2(1 / K.w, 0)), sigma: U(1) }); pass(blurMat, t.blur);
  Object.assign(blurMat.uniforms, { src: U(t.blur.texture), dir: U(new THREE.Vector2(0, 1 / K.h)), sigma: U(2.5) }); pass(blurMat, t.soft);
  // 2) 보이는 장면
  skyMat.uniforms.flip.value = 1; paperMat.uniforms.refl.value = t.soft.texture; paperMat.uniforms.res.value.set(K.w, K.h);
  renderer.setRenderTarget(t.hdr); renderer.render(main, camera);
  // 3) 화면 색으로
  finalMat.uniforms.src.value = t.hdr.texture; pass(finalMat, null);
  return renderer.domElement.toDataURL("image/png");
};
console.log("ready", Object.keys(geo).length, "parts");

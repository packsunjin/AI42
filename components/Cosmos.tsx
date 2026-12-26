"use client";

import { useEffect, useRef, type RefObject } from "react";
import { LINK_F, LINK_V, QUAD_F, QUAD_V, Sky, type SkyCloud, type SkyLink, type SkyStar } from "@/lib/starGl";

/** 별자리(SVG)와 은하(WebGL)가 함께 쓰는 카메라. 별자리가 매번 적고, 은하가 읽어서 똑같이 움직인다 */
export type View = {
  yaw: number;
  pitch: number;
  /** 1 = 입체, 0 = 평면 */
  k: number;
  zoom: number;
  px: number;
  py: number;
  f: number;
  size: number;
  /** 별을 고를 때마다 하나씩 는다. x, y 는 지도 가운데에서 잰 자리 */
  shock: { id: number; x: number; y: number };
  /** 바뀌면 입장 장면을 처음부터 다시 */
  intro: number;
  /** 별자리가 매번 적는, 그릴 것들 */
  stars: SkyStar[];
  links: SkyLink[];
  clouds: SkyCloud[];
  /** 은하가 켜졌으면 true: 별자리는 별과 선을 스스로 그리지 않고 맡긴다 */
  gl: boolean;
  onGl?: (on: boolean) => void;
  /** 별자리가 넣어 두는 확대, 처음 크기로 */
  zoomBy?: (k: number) => void;
  home?: () => void;
};
export const newView = (): View => ({ yaw: -0.35, pitch: 0.18, k: 1, zoom: 1, px: 0, py: 0, f: 1500, size: 1200, shock: { id: 0, x: 0, y: 0 }, intro: 0, stars: [], links: [], clouds: [], gl: false });

/* 은하의 별 하나하나. 별자리와 같은 회전, 같은 원근을 쓴다 */
const STAR_V = `precision highp float;
attribute vec4 a;attribute vec4 c;attribute float al;
uniform vec2 res,mid,pan;uniform float t,e,R,yaw,pitch,zoom,f,dpr,gain;uniform vec4 shock;
varying vec4 col;
void main(){
  float r=a.x*(1.+(1.-e)*2.6*a.w),g=a.y+t*.014+(1.-e)*5.*(1.25-a.x);
  vec3 p=vec3(r*cos(g),a.z*(1.+(1.-e)*6.),r*sin(g))*R;
  p=vec3(p.x,p.y*.52-p.z*.854,p.y*.854+p.z*.52);
  p=vec3(p.x*.94+p.y*.34,-p.x*.34+p.y*.94,p.z);
  float cy=cos(yaw),sy=sin(yaw),cp=cos(pitch),sp=sin(pitch);
  vec3 q=vec3(p.x*cy+p.z*sy,p.y,-p.x*sy+p.z*cy);
  q=vec3(q.x,q.y*cp-q.z*sp,q.y*sp+q.z*cp);
  float w=f+q.z;
  if(w<f*.12){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=0.;col=vec4(0.);return;}
  float s=f/w;
  vec2 at=pan+q.xy*s*zoom;
  vec2 d=at-shock.xy;float l=length(d)+.001;
  float hit=exp(-pow((l-shock.z)/(26.+shock.z*.09),2.))*shock.w;
  at+=d/l*hit*34.;
  vec2 px=(mid+at)*dpr;
  gl_Position=vec4(px.x/res.x*2.-1.,1.-px.y/res.y*2.,0.,1.);
  gl_PointSize=min(c.w*s*(.55+.45*zoom)*dpr*(1.+hit*.9),420.);
  float tw=.78+.22*sin(t*(1.+a.w*3.)+a.w*50.);
  float mid0=mix(c.w<60.?.3:.55,1.,smoothstep(.03,.3,a.x)); // 한가운데가 하얗게 타면 별자리가 묻힌다
  col=vec4(c.rgb*(1.+hit*2.4),mid0*al*(c.w<60.?gain:1.)*tw*smoothstep(0.,.35,e)*smoothstep(.12,.3,w/f));
}`;
const STAR_F = `precision mediump float;varying vec4 col;
void main(){float d=length(gl_PointCoord-.5)*2.;if(d>1.)discard;float k=1.-d;gl_FragColor=vec4(col.rgb*col.a*k*k,1.);}`;

/* 스쳐 지나가는 별: 빠를 때는 긴 빛줄기, 느릴 때는 점 */
const LINE_V = `precision highp float;
attribute vec4 a;uniform vec2 res,mid;uniform float go,len,f,dpr,glow;varying vec4 col;
void main(){
  float z=fract(a.z-go);float zz=z+a.w*len+.03;
  vec2 px=(mid+a.xy*f*.32/zz)*dpr;
  gl_Position=vec4(px.x/res.x*2.-1.,1.-px.y/res.y*2.,0.,1.);
  gl_PointSize=(.8+1.1*(1.-z))*dpr;
  float v=smoothstep(1.,.7,z)*smoothstep(0.,.08,z)*(1.-a.w*.85)*glow;
  col=vec4(mix(vec3(.62,.74,1.),vec3(1.),1.-a.w)*v,1.);
}`;
const LINE_F = `precision mediump float;varying vec4 col;void main(){gl_FragColor=col;}`;

function program(gl: WebGLRenderingContext, v: string, f: string) {
  const p = gl.createProgram()!;
  for (const [type, src] of [
    [gl.VERTEX_SHADER, v],
    [gl.FRAGMENT_SHADER, f],
  ] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
  const u: Record<string, WebGLUniformLocation | null> = {};
  for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
    const n = gl.getActiveUniform(p, i)!.name;
    u[n] = gl.getUniformLocation(p, n);
  }
  return { p, u };
}

/** 나선팔 네 개짜리 은하: 앞쪽은 큰 가스 구름, 뒤쪽은 작은 별 */
function build(stars: number, clouds: number) {
  const N = stars + clouds;
  const d = new Float32Array(N * 9);
  const bell = () => (Math.random() + Math.random() + Math.random()) / 1.5 - 1;
  for (let i = 0; i < N; i++) {
    const cloud = i < clouds;
    const core = Math.random() < (cloud ? 0.14 : 0.24);
    const r = core ? Math.abs(bell()) * 0.2 : 0.1 + Math.pow(Math.random(), 0.75) * 0.92;
    const arm = Math.floor(Math.random() * 4) * (Math.PI / 2);
    const loose = !core && Math.random() < 0.2;
    const ang = core || loose ? Math.random() * 6.2832 : arm + Math.log(r / 0.1) * 2.1 + bell() * (cloud ? 0.2 : 0.34);
    const thick = core ? 0.09 * (1 - r * 2.5) : 0.022;
    const m = Math.random();
    const mix = (a: number[], b: number[], k: number) => a.map((x, j) => x + (b[j] - x) * k);
    let c = core ? mix([1, 0.86, 0.78], [0.86, 0.82, 1], m) : mix([0.5, 0.66, 1], [0.62, 0.45, 1], Math.min(1, r * m * 1.6));
    if (!core && Math.random() < (cloud ? 0.26 : 0.08)) c = [1, 0.4, 0.68]; // 별이 태어나는 분홍 구름
    const bright = !cloud && Math.random() < 0.014;
    d.set(
      [r, ang, bell() * thick, Math.random(), ...c, cloud ? 90 + Math.random() * 190 : bright ? 7 + Math.random() * 7 : 1.3 + Math.random() * 2.1, cloud ? (core ? 0.075 : 0.085 * (1.15 - r * 0.6)) : bright ? 1 : 0.42 + Math.random() * 0.58],
      i * 9,
    );
  }
  return d;
}

export default function Cosmos({ view, stage }: { view: RefObject<View>; stage: RefObject<HTMLElement | null> }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!;
    const gl = cv.getContext("webgl", { antialias: false, alpha: false, preserveDrawingBuffer: true });
    if (!gl) return;
    const star = program(gl, STAR_V, STAR_F);
    const line = program(gl, LINE_V, LINE_F);
    const quad = program(gl, QUAD_V, QUAD_F);
    const link = program(gl, LINK_V, LINK_F);
    if (!star || !line || !quad || !link) return;
    const sky = new Sky();
    const qb = gl.createBuffer();
    const kb = gl.createBuffer();
    const v0 = view.current;
    v0.gl = true;
    v0.onGl?.(true);
    const robot = navigator.webdriver;
    const still = robot || matchMedia("(prefers-reduced-motion: reduce)").matches;
    const small = Math.min(innerWidth, innerHeight) < 600;
    const clouds = robot ? 60 : small ? 130 : 260;
    let stars = robot ? 6000 : small ? 18000 : 52000;
    const full = robot ? stars : small ? 18000 : 52000;
    const STREAKS = small ? 420 : 900;

    const sb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, sb);
    gl.bufferData(gl.ARRAY_BUFFER, build(stars, clouds), gl.STATIC_DRAW);
    const lb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, lb);
    const ld = new Float32Array(STREAKS * 8);
    for (let i = 0; i < STREAKS; i++) {
      const g = Math.random() * 6.2832;
      const r = 0.12 + Math.random() * 1.6;
      const z = Math.random();
      ld.set([Math.cos(g) * r, Math.sin(g) * r, z, 0, Math.cos(g) * r, Math.sin(g) * r, z, 1], i * 8);
    }
    gl.bufferData(gl.ARRAY_BUFFER, ld, gl.STATIC_DRAW);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.clearColor(0.014, 0.014, 0.045, 1);

    let dpr = Math.min(devicePixelRatio || 1, small ? 2 : 1.5);
    let mx = 0;
    let my = 0;
    const fit = () => {
      const box = cv.getBoundingClientRect();
      const s = stage.current?.getBoundingClientRect() ?? box;
      mx = s.left - box.left + s.width / 2;
      my = s.top - box.top + s.height / 2;
      cv.width = Math.round(cv.clientWidth * dpr);
      cv.height = Math.round(cv.clientHeight * dpr);
      gl.viewport(0, 0, cv.width, cv.height);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(cv);
    if (stage.current) ro.observe(stage.current);
    document.documentElement.classList.add("in-space"); // 뒤에 가려진 성운은 쉰다

    let raf = 0;
    let last = 0;
    let begin = 0;
    let intro = view.current.intro;
    let go = 0;
    let zoom = view.current.zoom;
    let shockId = view.current.shock.id;
    let shockAt = -1e9;
    let slow = 0;
    let frames = 0;
    const attr = (p: WebGLProgram, n: string, size: number, stride: number, off: number) => {
      const l = gl.getAttribLocation(p, n);
      gl.enableVertexAttribArray(l);
      gl.vertexAttribPointer(l, size, gl.FLOAT, false, stride, off);
    };
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      if (!last) {
        last = now;
        begin = now;
      } else if (still && now - last < 200) return;
      const gap = now - last;
      const dt = Math.min(0.05, gap / 1000);
      last = now;
      const v = view.current;
      // 느린 기기면 화질과 별 수를 스스로 낮춘다
      if (!still && gap < 500 && ++frames > 20) {
        slow = slow * 0.95 + gap * 0.05;
        if (slow > 30 && frames > 80 && (dpr > 0.7 || stars > 12000)) {
          frames = 21;
          slow = 16;
          // 배경 별부터 줄이고, 그래도 느리면 화질을 낮춘다 (화질을 낮추면 별자리의 별까지 흐려진다)
          if (stars > 12000 && dpr <= 1.5) stars = Math.max(12000, Math.round(stars * 0.55));
          else {
            dpr = dpr > 1.5 ? 1.5 : dpr > 1 ? 1 : Math.max(0.7, dpr * 0.8);
            fit();
          }
        }
      }
      if (v.intro !== intro) {
        intro = v.intro;
        begin = now;
      }
      const at = still ? 9 : (now - begin) / 1000;
      const e = 1 - Math.pow(1 - Math.min(1, at / 3), 3);
      // 들어올 때와 다른 별로 날아갈 때 빨라진다
      const speed = still ? 0 : 0.01 + 1.5 * Math.pow(1 - Math.min(1, at / 1.9), 2) + Math.min(0.5, Math.abs(v.zoom - zoom) * 14);
      zoom = v.zoom;
      go += speed * dt;
      if (v.shock.id !== shockId) {
        shockId = v.shock.id;
        shockAt = now;
      }
      const sh = still ? 9 : (now - shockAt) / 1000;

      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(line.p);
      gl.bindBuffer(gl.ARRAY_BUFFER, lb);
      attr(line.p, "a", 4, 16, 0);
      gl.uniform2f(line.u.res, cv.width, cv.height);
      gl.uniform2f(line.u.mid, mx, my);
      gl.uniform1f(line.u.go, go);
      gl.uniform1f(line.u.len, Math.min(0.3, speed * 0.16));
      gl.uniform1f(line.u.f, v.size);
      gl.uniform1f(line.u.dpr, dpr);
      gl.uniform1f(line.u.glow, 0.85);
      gl.drawArrays(gl.LINES, 0, STREAKS * 2);
      gl.drawArrays(gl.POINTS, 0, STREAKS);

      gl.useProgram(star.p);
      gl.bindBuffer(gl.ARRAY_BUFFER, sb);
      attr(star.p, "a", 4, 36, 0);
      attr(star.p, "c", 4, 36, 16);
      attr(star.p, "al", 1, 36, 32);
      gl.uniform2f(star.u.res, cv.width, cv.height);
      gl.uniform2f(star.u.mid, mx, my);
      gl.uniform2f(star.u.pan, v.px, v.py);
      gl.uniform1f(star.u.t, still ? 20 : now / 1000);
      gl.uniform1f(star.u.e, e);
      gl.uniform1f(star.u.R, v.size * 0.66);
      gl.uniform1f(star.u.gain, Math.sqrt(full / stars)); // 별을 줄였으면 그만큼 밝게
      gl.uniform1f(star.u.yaw, v.yaw * v.k);
      gl.uniform1f(star.u.pitch, v.pitch * v.k);
      gl.uniform1f(star.u.zoom, v.zoom);
      gl.uniform1f(star.u.f, v.f);
      gl.uniform1f(star.u.dpr, dpr);
      gl.uniform4f(star.u.shock, v.shock.x, v.shock.y, sh * v.size * 0.55, Math.max(0, 1 - sh / 1.8));
      gl.drawArrays(gl.POINTS, 0, clouds + stars);

      // 별자리: 선 → 성운 → 별 (먼 별부터)
      sky.update(v.stars, v.links, v.clouds, still ? 9 : dt, still ? 9 : at - 1.3);
      const layer = (pr: NonNullable<typeof quad>, buf: WebGLBuffer | null, data: Float32Array, count: number, mode: number) => {
        gl.useProgram(pr.p);
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, count * 12), gl.DYNAMIC_DRAW);
        attr(pr.p, "a", 4, 48, 0);
        attr(pr.p, "c", 4, 48, 16);
        attr(pr.p, "d", 4, 48, 32);
        gl.uniform2f(pr.u.res, cv.width, cv.height);
        gl.uniform2f(pr.u.mid, mx, my);
        gl.uniform1f(pr.u.dpr, dpr);
        gl.uniform1f(pr.u.t, still ? 20 : (now / 1000) % 1000);
        gl.drawArrays(mode, 0, count);
      };
      if (sky.linkCount) layer(link, kb, sky.links, sky.linkCount, gl.TRIANGLE_STRIP);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      if (sky.quadCount) layer(quad, qb, sky.quads, sky.quadCount, gl.TRIANGLES);
      gl.blendFunc(gl.ONE, gl.ONE);
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      v0.gl = false;
      v0.onGl?.(false);
      ro.disconnect();
      document.documentElement.classList.remove("in-space");
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    };
  }, [view, stage]);
  return <canvas ref={ref} className="cosmos" aria-hidden />;
}

"use client";

import { useEffect, useRef } from "react";

const VERT = `attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`;

// 흐르는 성운 + 세 겹 별 + 은하수 띠. 남색 바탕에 파랑, 보라, 분홍 빛
const FRAG = `precision mediump float;
uniform vec2 r;uniform float t;uniform vec2 m;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){float v=0.,a=.5;mat2 R=mat2(.8,.6,-.6,.8);for(int i=0;i<5;i++){v+=a*n(p);p=R*p*2.02;a*=.5;}return v;}
float stars(vec2 p,float s,float tw){vec2 g=floor(p*s),f=fract(p*s)-.5;float k=h(g);
if(k<.9)return 0.;vec2 o=vec2(h(g+1.3),h(g+7.1))-.5;float d=length(f-o*.7);
float b=smoothstep(.06,0.,d)*(.6+.4*sin(t*tw*(1.+k*3.)+k*40.));
return b+smoothstep(.02,0.,abs(f.x-o.x*.7))*smoothstep(.2,0.,abs(f.y-o.y*.7))*b*.6
+smoothstep(.02,0.,abs(f.y-o.y*.7))*smoothstep(.2,0.,abs(f.x-o.x*.7))*b*.6;}
void main(){vec2 uv=gl_FragCoord.xy/r;vec2 p=(gl_FragCoord.xy-.5*r)/r.y;
vec2 q=p+m*.06;float T=t*.018;
float a=fb(q*1.3+vec2(T,-T*.6));float b=fb(q*2.2+a*1.6-vec2(T*1.4,T*.3));
float c=fb(q*4.+b*2.-T);
float band=exp(-pow((q.y+q.x*.35-.12+(a-.5)*.5)*2.3,2.));
vec3 base=vec3(.027,.031,.094);
vec3 blue=vec3(.22,.42,1.);vec3 vio=vec3(.5,.32,1.);vec3 pink=vec3(1.,.3,.58);vec3 ice=vec3(.75,.85,1.);
vec3 col=base;
col+=blue*pow(b,2.6)*1.15*(.35+band);
col+=vio*pow(a,3.2)*.9*(.4+band*.8);
col+=pink*pow(c*b,2.4)*.9*band;
col+=ice*pow(max(b-.45,0.)*1.8,3.)*band*1.4;
col*=1.-smoothstep(.55,.95,c)*.55*band;
vec2 sp=p+m*.015;col+=vec3(.8,.86,1.)*stars(sp,9.,.8)*.55;
sp=p+m*.035;col+=vec3(1.)*stars(sp+3.1,18.,1.4)*.5;
sp=p+m*.07;col+=vec3(.85,.9,1.)*stars(sp+7.7,34.,2.2)*.35*(.4+band);
col+=blue*.05*(1.-length(uv-vec2(.85,.95)));
col*=1.-.35*pow(length(uv-.5)*1.25,2.2);
gl_FragColor=vec4(col,1.);}`;

/** 화면 전체 뒤에서 실시간으로 그리는 성운 (WebGL). 안 되는 기기면 CSS 하늘이 그대로 보인다 */
export default function Nebula() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!;
    const gl = cv.getContext("webgl", { antialias: false, alpha: false, powerPreference: "low-power" });
    if (!gl) return;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };
    const pr = gl.createProgram()!;
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return;
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, "p");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const uR = gl.getUniformLocation(pr, "r"), uT = gl.getUniformLocation(pr, "t"), uM = gl.getUniformLocation(pr, "m");
    document.documentElement.classList.add("gl-sky");

    // 화질은 화면의 절반쯤: 성운은 흐릿해야 예쁘고, 그래야 가볍다
    const fit = () => {
      const s = Math.min(1, 900 / Math.max(innerWidth, innerHeight)) * 0.75;
      cv.width = Math.round(innerWidth * s);
      cv.height = Math.round(innerHeight * s);
      gl.viewport(0, 0, cv.width, cv.height);
    };
    fit();
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches || navigator.webdriver;
    if (navigator.webdriver) document.documentElement.classList.add("still");
    let mx = 0, my = 0, tx = 0, ty = 0, raf = 0, last = 0;
    const t0 = performance.now() - 40000;
    const onMove = (e: PointerEvent) => {
      tx = e.clientX / innerWidth - 0.5;
      ty = 0.5 - e.clientY / innerHeight;
    };
    addEventListener("pointermove", onMove, { passive: true });
    const calm = () => still || document.documentElement.classList.contains("calm"); // 느린 기기면 멈춘 그림 한 장 (Calm.tsx)
    const paint = (now: number) => {
      mx += (tx - mx) * 0.05;
      my += (ty - my) * 0.05;
      gl.uniform2f(uR, cv.width, cv.height);
      gl.uniform1f(uT, (now - t0) / 1000);
      gl.uniform2f(uM, mx, my);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const draw = (now: number) => {
      raf = calm() ? 0 : requestAnimationFrame(draw);
      if (now - last < 33 || document.documentElement.classList.contains("in-space")) return; // 30장/초면 충분, 키워드 우주에 가려지면 쉰다
      last = now;
      paint(now);
    };
    const resize = () => (fit(), raf || paint(performance.now())); // 크기가 바뀌면 그림이 지워지니 멈춰 있어도 다시 그린다
    addEventListener("resize", resize);
    const vis = () => {
      cancelAnimationFrame(raf);
      raf = 0;
      if (!document.hidden && !calm()) raf = requestAnimationFrame(draw);
    };
    document.addEventListener("visibilitychange", vis);
    draw(performance.now() + 1000);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("resize", resize);
      removeEventListener("pointermove", onMove);
      document.removeEventListener("visibilitychange", vis);
      document.documentElement.classList.remove("gl-sky");
    };
  }, []);
  return <canvas ref={ref} className="nebula" aria-hidden />;
}

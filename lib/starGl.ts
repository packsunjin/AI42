/*
 * 별자리의 별, 선, 성운을 그래픽 카드로 그린다. (components/Cosmos.tsx 가 은하 위에 이어서 그린다)
 * 자리는 모두 지도 가운데에서 잰 CSS 픽셀이다. 글자와 누르는 자리는 SVG(Galaxy.tsx)에 남아 있다.
 */
export type SkyStar = { id: string; x: number; y: number; r: number; c: number[]; a: number; big: boolean };
export type SkyLink = { id: string; x1: number; y1: number; x2: number; y2: number; cx: number; cy: number; c1: number[]; c2: number[]; w: number; a: number; dots: boolean; on: boolean };
export type SkyCloud = { id: string; x: number; y: number; rx: number; ry: number; c: number[]; a: number };

const HEAD = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
`;
const NOISE = `
float h2(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){return ns(p)*.55+ns(p*2.1+7.)*.3+ns(p*4.3+3.)*.15;}`;

export const QUAD_V = `precision highp float;
attribute vec4 a;attribute vec4 c;attribute vec4 d;
uniform vec2 res,mid;uniform float dpr;
varying vec2 q;varying vec4 col;varying vec4 k;
void main(){q=a.zw;col=c;k=d;vec2 px=(mid+a.xy)*dpr;gl_Position=vec4(px.x/res.x*2.-1.,1.-px.y/res.y*2.,0.,1.);}`;
/* k = (종류, 씨앗, 별 반지름 px, 큰 별인가) */
export const QUAD_F = `${HEAD}varying vec2 q;varying vec4 col;varying vec4 k;uniform float t;${NOISE}
void main(){
  float l=length(q);if(l>1.)discard;
  if(k.x>.5){ // 성운
    float f=(1.-l)*(1.-l)*(.35+1.3*fb(q*2.4+k.y*9.+t*.015));
    gl_FragColor=vec4(col.rgb*col.a*f,0.);return;
  }
  float d=l*10.;vec2 n=q/(l+1e-4);
  // 별 표면: 가운데가 밝고 가장자리로 갈수록 제 색, 쌀알 무늬가 천천히 끓는다
  float aa=1.2/max(k.z,1.);
  float in1=1.-smoothstep(1.-aa,1.+aa,d);
  float z=sqrt(max(0.,1.-d*d));
  float gr=fb(q*26.+k.y*20.+vec2(t*.12,-t*.09));
  vec3 hot=mix(col.rgb,vec3(1.),.62),deep=col.rgb*col.rgb*.75;
  vec3 body=mix(deep,hot,smoothstep(.22,.78,gr*.75+z*.42))*(.55+.5*z)+col.rgb*pow(1.-z,3.)*.5;
  // 불꽃: 가장자리에서 바깥으로 일렁인다
  float fl=ns(n*3.2+vec2(k.y*17.,d*.5-t*.55))*.65+ns(n*7.+vec2(d*.9-t*.8,k.y*5.))*.35;
  float o=max(d-1.,0.);
  float cor=exp(-o*(2.3-1.5*fl*k.w))*(.45+.9*fl)*(1.-in1);
  float edge=(1.-l);
  float halo=.2*exp(-o*.55)*edge+.05*edge*edge;
  vec3 s=body*in1+mix(col.rgb,vec3(1.),.25*exp(-o*3.))*cor*.8+col.rgb*halo;
  if(k.w>.5){ // 큰 별: 망원경 사진처럼 빛줄기와 퍼지는 고리
    vec2 p=abs(q)*10.*k.z;float bw=.7+k.z*.035,tw=.8+.2*sin(t*1.3+k.y*30.);
    float sp=exp(-p.y/bw)*pow(1.-min(1.,abs(q.x)),3.)+exp(-p.x/bw)*pow(1.-min(1.,abs(q.y)*1.25),3.);
    vec2 g=abs(vec2(q.x+q.y,q.x-q.y))*.7071;vec2 gp=g*10.*k.z;
    sp+=.35*(exp(-gp.y/bw)*pow(1.-min(1.,g.x*2.2),3.)+exp(-gp.x/bw)*pow(1.-min(1.,g.y*2.2),3.));
    s+=mix(vec3(1.),col.rgb,.25+.6*l)*sp*tw*.7*(1.-in1*.75);
    float w=fract(t/4.+k.y*3.);float rr=(d-1.2-w*4.)*2.2;
    s+=col.rgb*exp(-rr*rr)*(1.-w)*(1.-w)*.28;
  }
  // 별 몸은 뒤의 은하와 선을 가린다. 둘레의 빛은 더해진다
  gl_FragColor=vec4(s*col.a,max(in1,exp(-o*2.2)*.55)*min(1.,col.a*1.4));
}`;

/* 선: a = (자리, 옆으로 -1~1, 앞에서부터 0~1), d = (굵기, 씨앗, 길이, 그려진 정도), 점선이면 굵기가 음수 */
export const LINK_V = `precision highp float;
attribute vec4 a;attribute vec4 c;attribute vec4 d;
uniform vec2 res,mid;uniform float dpr;varying vec2 q;varying vec4 col;varying vec4 k;
void main(){q=a.zw;col=c;k=d;vec2 px=(mid+a.xy)*dpr;gl_Position=vec4(px.x/res.x*2.-1.,1.-px.y/res.y*2.,0.,1.);}`;
export const LINK_F = `${HEAD}varying vec2 q;varying vec4 col;varying vec4 k;uniform float t;
void main(){
  if(q.y>k.w)discard;
  float w=abs(k.x);float p=abs(q.x)*(w*.5+6.);
  float line=1.-smoothstep(w*.5-.5,w*.5+.8,p);
  float glow=exp(-p*.55)*.3*(1.-abs(q.x));
  if(k.x<0.){float g=fract(q.y*k.z/7.)-.5;line*=1.-smoothstep(.16,.26,abs(g));}
  float back=fract(t/(2.6+k.y*2.4)+k.y*5.)*1.3-q.y; // 빛 알갱이가 꼬리를 끌고 흐른다
  float run=k.x<0.?0.:step(0.,back)*exp(-back*9.)+exp(-back*back*900.)*.8;
  vec3 s=col.rgb*(line+glow)*col.a+mix(col.rgb,vec3(1.),.7)*run*(line+glow*1.6)*min(1.,col.a*1.8);
  gl_FragColor=vec4(s*smoothstep(.02,.12,q.y)*smoothstep(.02,.12,1.-q.y),1.);
}`;

const SEG = 22;
/** 이름마다 정해진 0~1 숫자 */
const seed = (s: string) => {
  let h = 7;
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return ((h >>> 0) % 997) / 997;
};

/** 별과 성운(사각형), 선(띠)을 꼭짓점으로 바꾼다. 밝기는 앞 장면에서 부드럽게 넘어간다 */
export class Sky {
  quads = new Float32Array(0);
  links = new Float32Array(0);
  quadCount = 0;
  linkCount = 0;
  private lit = new Map<string, number>();

  private glow(id: string, to: number, k: number) {
    const v = this.lit.get(id) ?? 0;
    const n = v + (to - v) * k;
    this.lit.set(id, n);
    return n;
  }

  /** at = 입장한 뒤 지난 초 (별은 하나씩, 선은 그 뒤에 그어진다) */
  update(stars: SkyStar[], links: SkyLink[], clouds: SkyCloud[], dt: number, at: number) {
    const k = dt > 5 ? 1 : 1 - Math.exp(-dt * 7);
    const need = (stars.length + clouds.length) * 6 * 12;
    if (this.quads.length < need) this.quads = new Float32Array(need);
    let o = 0;
    const put = (x: number, y: number, hx: number, hy: number, c: number[], a: number, kind: number, sd: number, r: number, big: number) => {
      const b = this.quads;
      for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [-1, 1], [1, -1], [1, 1]]) {
        b[o++] = x + u * hx; b[o++] = y + v * hy; b[o++] = u; b[o++] = v;
        b[o++] = c[0]; b[o++] = c[1]; b[o++] = c[2]; b[o++] = a;
        b[o++] = kind; b[o++] = sd; b[o++] = r; b[o++] = big;
      }
    };
    const soft = Math.min(1, at / 2);
    for (const c of clouds) put(c.x, c.y, c.rx, c.ry, c.c, this.glow("c" + c.id, c.a, k) * soft, 1, seed(c.id), 1, 0);
    stars.forEach((s, i) => {
      const p = Math.min(1, Math.max(0, (at - 0.15 - seed(s.id) * 1.3) / 0.7));
      const pop = 1 + 2.7 * (p - 1) ** 3 + 1.7 * (p - 1) ** 2; // 살짝 커졌다 제자리로
      put(s.x, s.y, s.r * 10 * pop, s.r * 10 * pop, s.c, this.glow("s" + s.id, s.a, k) * Math.min(1, p * 2), 0, seed(s.id), s.r * pop, s.big ? 1 : 0);
    });
    this.quadCount = o / 12;

    const max = links.length * (SEG * 2 + 4) * 12;
    if (this.links.length < max) this.links = new Float32Array(max);
    const b = this.links;
    o = 0;
    links.forEach((e, i) => {
      const a = this.glow("l" + e.id, e.a, k);
      if (a < 0.004) return;
      const len = Math.hypot(e.x2 - e.x1, e.y2 - e.y1);
      const half = e.w / 2 + 6;
      const drawn = Math.min(1, Math.max(0, (at - 0.7 - (i % 24) * 0.05) / 0.9)) * 1.01;
      const sd = seed(e.id);
      const vert = (j: number, side: number) => {
        const u = j / SEG;
        const m = 1 - u;
        const x = m * m * e.x1 + 2 * m * u * e.cx + u * u * e.x2;
        const y = m * m * e.y1 + 2 * m * u * e.cy + u * u * e.y2;
        const tx = m * (e.cx - e.x1) + u * (e.x2 - e.cx);
        const ty = m * (e.cy - e.y1) + u * (e.y2 - e.cy);
        const l = Math.hypot(tx, ty) || 1;
        b[o++] = x - (ty / l) * half * side; b[o++] = y + (tx / l) * half * side; b[o++] = side; b[o++] = u;
        for (let c = 0; c < 3; c++) b[o++] = e.c1[c] * m + e.c2[c] * u;
        b[o++] = a;
        b[o++] = e.dots ? -e.w : e.w; b[o++] = sd; b[o++] = len; b[o++] = drawn;
      };
      vert(0, -1); // 띠와 띠 사이를 넓이 0인 세모로 잇는다
      for (let j = 0; j <= SEG; j++) {
        vert(j, -1);
        vert(j, 1);
      }
      vert(SEG, 1);
    });
    this.linkCount = o / 12;
  }
}

/** "#7aa2ff" 또는 "hsl(210 85% 70%)" → 0~1 rgb */
export function rgb(c: string): number[] {
  if (c[0] === "#") return [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);
  const [h, s, l] = (c.match(/[\d.]+/g) ?? ["0", "0", "70"]).map(Number);
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
  return [0, 8, 4].map((n) => {
    const k = (n + h / 30) % 12;
    return l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  });
}

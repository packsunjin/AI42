import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import type { Face } from "./fontWidths";
import type { FontPart, Fonts } from "./pdf";

/*
 * PDF 에 넣을 글꼴에서 쓴 글자만 잘라 낸다. 글꼴 전체는 3MB 라서 폰으로 받기에 무겁다.
 * 나눔명조와 프리텐다드는 OFL 이라 문서에 넣어도 된다.
 */

const DIR = path.join(process.cwd(), "node_modules");
const GOTHIC = path.join(DIR, "pretendard/dist/public/static/alternative/Pretendard-Regular.ttf");
const FILES: Record<Face, string[]> = {
  batang: [path.join(DIR, "@fontsource/nanum-myeongjo/files/nanum-myeongjo-korean-400-normal.woff"), GOTHIC], // 없는 기호는 뒤의 글꼴에서
  gothic: [GOTHIC],
  bold: [path.join(DIR, "pretendard/dist/public/static/alternative/Pretendard-Bold.ttf")],
};

type Font = { t: Record<string, Buffer>; glyph: Map<number, number>; units: number; widths: number };
const g = globalThis as unknown as { __fonts?: Map<string, Font> };
const cache = g.__fonts ?? (g.__fonts = new Map());

/** 글꼴 파일(ttf, woff)의 표들 */
function tables(b: Buffer): Record<string, Buffer> {
  const out: Record<string, Buffer> = {};
  const woff = b.toString("latin1", 0, 4) === "wOFF";
  const n = b.readUInt16BE(woff ? 12 : 4);
  for (let i = 0; i < n; i++) {
    const at = woff ? 44 + 20 * i : 12 + 16 * i;
    const tag = b.toString("latin1", at, at + 4);
    if (woff) {
      const [from, packed, full] = [4, 8, 12].map((k) => b.readUInt32BE(at + k));
      const d = b.subarray(from, from + packed);
      out[tag] = packed < full ? zlib.inflateSync(d) : Buffer.from(d);
    } else out[tag] = b.subarray(b.readUInt32BE(at + 8), b.readUInt32BE(at + 8) + b.readUInt32BE(at + 12));
  }
  return out;
}

/** 글자 → 글꼴 안 번호 */
function cmap(t: Buffer): Map<number, number> {
  const m = new Map<number, number>();
  for (let i = 0; i < t.readUInt16BE(2); i++) {
    const o = t.readUInt32BE(8 + 8 * i);
    const format = t.readUInt16BE(o);
    if (format === 12) {
      for (let k = 0; k < t.readUInt32BE(o + 12); k++) {
        const p = o + 16 + 12 * k;
        const from = t.readUInt32BE(p);
        for (let c = from; c <= t.readUInt32BE(p + 4); c++) m.set(c, t.readUInt32BE(p + 8) + c - from);
      }
    } else if (format === 4) {
      const n = t.readUInt16BE(o + 6);
      for (let k = 0; k < n; k += 2) {
        const [end, start, delta] = [14, 16 + n, 16 + 2 * n].map((x) => t.readUInt16BE(o + x + k));
        const at = o + 16 + 3 * n + k;
        const range = t.readUInt16BE(at);
        for (let c = start; c <= end && c < 0xffff; c++) {
          const v = range ? t.readUInt16BE(at + range + 2 * (c - start)) : c;
          const id = v || !range ? (v + delta) & 0xffff : 0;
          if (id && !m.has(c)) m.set(c, id);
        }
      }
    }
  }
  return m;
}

function open(file: string): Font {
  let f = cache.get(file);
  if (!f) {
    const t = tables(fs.readFileSync(file));
    f = { t, glyph: cmap(t.cmap), units: t.head.readUInt16BE(18), widths: t.hhea.readUInt16BE(34) };
    cache.set(file, f);
  }
  return f;
}

/** 번호는 그대로 두고, 안 쓴 글자의 그림만 뺀 글꼴 */
function cut(f: Font, ids: Set<number>): Buffer {
  const { t } = f;
  const long = t.head.readUInt16BE(50) === 1;
  const total = t.maxp.readUInt16BE(4);
  const at = (i: number) => (long ? t.loca.readUInt32BE(4 * i) : 2 * t.loca.readUInt16BE(2 * i));
  // 다른 글자를 불러 쓰는 글자는 그 글자도 넣는다
  const todo = [...ids];
  for (let id = todo.pop(); id !== undefined; id = todo.pop()) {
    const d = t.glyf.subarray(at(id), at(id + 1));
    if (d.length < 10 || d.readInt16BE(0) >= 0) continue;
    for (let p = 10, flags = 0x20; flags & 0x20; ) {
      flags = d.readUInt16BE(p);
      const part = d.readUInt16BE(p + 2);
      if (!ids.has(part)) todo.push(part), ids.add(part);
      p += 4 + (flags & 1 ? 4 : 2) + (flags & 8 ? 2 : flags & 0x40 ? 4 : flags & 0x80 ? 8 : 0);
    }
  }
  const loca = Buffer.alloc(4 * (total + 1));
  const glyf: Buffer[] = [];
  let size = 0;
  for (let i = 0; i < total; i++) {
    loca.writeUInt32BE(size, 4 * i);
    if (!ids.has(i)) continue;
    const d = t.glyf.subarray(at(i), at(i + 1));
    glyf.push(d, Buffer.alloc((4 - (d.length % 4)) % 4));
    size += d.length + ((4 - (d.length % 4)) % 4);
  }
  loca.writeUInt32BE(size, 4 * total);
  const hmtx = Buffer.alloc(t.hmtx.length);
  for (const i of ids) {
    if (i < f.widths) t.hmtx.copy(hmtx, 4 * i, 4 * i, 4 * i + 4);
    else t.hmtx.copy(hmtx, 4 * f.widths + 2 * (i - f.widths), 4 * f.widths + 2 * (i - f.widths), 4 * f.widths + 2 * (i - f.widths) + 2);
  }
  t.hmtx.copy(hmtx, 4 * (f.widths - 1), 4 * (f.widths - 1), 4 * f.widths);
  const head = Buffer.from(t.head);
  head.writeUInt32BE(0, 8);
  head.writeUInt16BE(1, 50);
  return build({ ...("cvt " in t ? { "cvt ": t["cvt "] } : {}), ...("fpgm" in t ? { fpgm: t.fpgm } : {}), glyf: Buffer.concat(glyf), head, hhea: t.hhea, hmtx, loca, maxp: t.maxp, ...("prep" in t ? { prep: t.prep } : {}) });
}

function build(t: Record<string, Buffer>): Buffer {
  const tags = Object.keys(t).sort();
  const sum = (b: Buffer) => {
    let s = 0;
    for (let i = 0; i < b.length; i += 4) s = (s + ((b[i] << 24) | ((b[i + 1] ?? 0) << 16) | ((b[i + 2] ?? 0) << 8) | (b[i + 3] ?? 0))) >>> 0;
    return s;
  };
  const pow = 2 ** Math.floor(Math.log2(tags.length));
  const dir = Buffer.alloc(12 + 16 * tags.length);
  dir.writeUInt32BE(0x00010000, 0);
  [tags.length, pow * 16, Math.log2(pow), tags.length * 16 - pow * 16].forEach((v, i) => dir.writeUInt16BE(v, 4 + 2 * i));
  let at = dir.length;
  const body: Buffer[] = [];
  let headAt = 0;
  tags.forEach((tag, i) => {
    const d = t[tag];
    if (tag === "head") headAt = at;
    dir.write(tag, 12 + 16 * i, "latin1");
    [sum(d), at, d.length].forEach((v, k) => dir.writeUInt32BE(v, 16 + 16 * i + 4 * k));
    body.push(d, Buffer.alloc((4 - (d.length % 4)) % 4));
    at += d.length + ((4 - (d.length % 4)) % 4);
  });
  const out = Buffer.concat([dir, ...body]);
  out.writeUInt32BE((0xb1b0afba - sum(out)) >>> 0, headAt + 8);
  return out;
}

/** 얼굴(바탕, 돋움, 굵은 돋움)마다 쓸 글자들 → 잘라 낸 글꼴 */
export function fontParts(want: Partial<Record<Face, string>>): Fonts {
  const out: Fonts = { batang: [], gothic: [], bold: [] };
  for (const face of Object.keys(out) as Face[]) {
    let rest = [...new Set(want[face] ? want[face] + "□" : "")];
    for (const file of FILES[face]) {
      if (!rest.length) break;
      const f = open(file);
      const k = 1000 / f.units;
      const glyphs: FontPart["glyphs"] = {};
      const ids = new Set([0]);
      rest = rest.filter((ch) => {
        const id = f.glyph.get(ch.codePointAt(0)!);
        if (id === undefined) return true;
        ids.add(id);
        glyphs[ch] = [id, Math.round(k * f.t.hmtx.readUInt16BE(4 * Math.min(id, f.widths - 1)))];
        return false;
      });
      if (!Object.keys(glyphs).length) continue;
      const data = cut(f, ids);
      out[face].push({
        data: zlib.deflateSync(data).toString("base64"), length: data.length, glyphs,
        ascent: Math.round(k * f.t.hhea.readInt16BE(4)), descent: Math.round(k * f.t.hhea.readInt16BE(6)),
        box: [36, 38, 40, 42].map((p) => Math.round(k * f.t.head.readInt16BE(p))),
      });
    }
  }
  return out;
}

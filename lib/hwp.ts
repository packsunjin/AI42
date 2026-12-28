/*
 * 한글 .hwp (HWP 5.0) 에서 글 꺼내기. 학교 양식은 대부분 이 파일이다.
 * 파일 안은 MS 복합 문서(CFB): FileHeader 에 압축 여부, BodyText/Section0.. 에 문단 기록(압축).
 * 표는 탭으로 나눈 줄로 (lib/blocks.ts, lib/importDoc.ts 의 hwpx 와 같게). 머리말·꼬리말·각주는 뺀다.
 */
import { inflateRawSync } from "node:zlib";

type Entry = { name: string; type: number; left: number; right: number; child: number; start: number; size: number };

/** CFB 안의 스트림들 (경로 → 바이트) */
function streams(buf: Buffer): Map<string, Buffer> {
  if (buf.length < 512 || buf.readUInt32LE(0) !== 0xe011cfd0 || buf.readUInt32LE(4) !== 0xe11ab1a1) throw new Error("not hwp5");
  const shift = buf.readUInt16LE(0x1e);
  if ((shift !== 9 && shift !== 12) || buf.readUInt16LE(0x20) !== 6) throw new Error("not hwp5");
  const ss = 1 << shift; // 섹터 크기 (512 또는 4096)
  const ms = 64; // 작은 섹터
  const cutoff = buf.readUInt32LE(0x38); // 이보다 작은 스트림은 작은 섹터에
  // 망가지거나 일부러 꼬아 둔 파일이 서버 메모리를 다 쓰지 않게: 섹터 번호는 파일 안에 있는 것만, 고리는 한 번만 돈다
  const nSec = Math.floor(buf.length / ss) - 1;
  const sector = (n: number) => buf.subarray((n + 1) * ss, (n + 2) * ss);
  const ints = (b: Buffer) => Array.from({ length: Math.floor(b.length / 4) }, (_, k) => b.readInt32LE(k * 4));
  // FAT 이 있는 섹터 번호: 머리의 109개 + DIFAT 섹터들
  const difat = ints(buf.subarray(0x4c, 0x200));
  for (let d = buf.readInt32LE(0x44), n = 0; d >= 0 && d < nSec && n < 4096; n++) {
    const s = ints(sector(d));
    difat.push(...s.slice(0, -1));
    d = s[s.length - 1];
  }
  const fat = [...new Set(difat.filter((f) => f >= 0 && f < nSec))].flatMap((f) => ints(sector(f))).slice(0, nSec);
  const chain = (start: number, table: number[]) => {
    const out: number[] = [];
    const seen = new Set<number>();
    for (let n = start; n >= 0 && n < table.length && !seen.has(n); n = table[n]) seen.add(n), out.push(n);
    return out;
  };
  const read = (start: number) => Buffer.concat(chain(start, fat).map(sector));
  const dir = read(buf.readInt32LE(0x30));
  const entries: Entry[] = [];
  for (let o = 0; o + 128 <= dir.length; o += 128) {
    const len = Math.min(64, dir.readUInt16LE(o + 0x40));
    entries.push({
      name: dir.subarray(o, o + Math.max(0, len - 2)).toString("utf16le"),
      type: dir[o + 0x42],
      left: dir.readInt32LE(o + 0x44),
      right: dir.readInt32LE(o + 0x48),
      child: dir.readInt32LE(o + 0x4c),
      start: dir.readInt32LE(o + 0x74),
      size: dir.readUInt32LE(o + 0x78),
    });
  }
  const mini = read(entries[0].start); // 작은 섹터들이 모여 있는 곳 (뿌리 항목)
  const minifat = buf.readInt32LE(0x3c) >= 0 ? ints(read(buf.readInt32LE(0x3c))) : [];
  const body = (e: Entry) =>
    (e.size < cutoff ? Buffer.concat(chain(e.start, minifat).map((n) => mini.subarray(n * ms, (n + 1) * ms))) : read(e.start)).subarray(0, e.size);
  // 디렉터리는 이진 나무: 왼쪽·오른쪽은 같은 폴더, child 는 폴더 안
  const out = new Map<string, Buffer>();
  const seen = new Set<number>();
  const todo: [number, string][] = [[entries[0].child, ""]];
  while (todo.length) {
    const [i, path] = todo.pop()!;
    if (i < 0 || i >= entries.length || seen.has(i)) continue;
    seen.add(i);
    const e = entries[i];
    todo.push([e.left, path], [e.right, path]);
    if (e.type === 2) out.set(path + e.name, body(e));
    if (e.type === 1) todo.push([e.child, path + e.name + "/"]);
  }
  return out;
}

/* ---------- 문단 기록 ---------- */

const PARA_HEADER = 66;
const PARA_TEXT = 67;
const CTRL_HEADER = 71;
const LIST_HEADER = 72;
const TABLE = 77;
type Rec = { tag: number; level: number; data: Buffer };

function records(b: Buffer): Rec[] {
  const out: Rec[] = [];
  for (let o = 0; o + 4 <= b.length; ) {
    const h = b.readUInt32LE(o);
    o += 4;
    let size = h >>> 20;
    if (size === 0xfff) {
      size = b.readUInt32LE(o);
      o += 4;
    }
    out.push({ tag: h & 0x3ff, level: (h >>> 10) & 0x3ff, data: b.subarray(o, o + size) });
    o += size;
  }
  return out;
}

/** 글자 사이의 조판 부호: 표·그림·각주 자리 같은 것은 8글자 크기라 건너뛴다 */
const WIDE = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 12, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23]);
function paraText(d: Buffer) {
  let s = "";
  for (let k = 0; k + 1 < d.length; ) {
    const c = d.readUInt16LE(k);
    if (c >= 32) s += String.fromCharCode(c);
    else if (WIDE.has(c)) {
      if (c === 9) s += " "; // 탭은 띄어쓰기로 (줄이 표로 보이지 않게)
      k += 14;
    } else if (c === 10) s += "\n";
    else if (c === 24) s += "-";
    else if (c === 30 || c === 31) s += " ";
    k += 2;
  }
  return s;
}

/** 문단 스타일 이름 (DocInfo 의 스타일 기록, 순서가 번호). 제목 스타일 문단은 소제목으로 */
function styleNames(info: Buffer): string[] {
  return records(info)
    .filter((r) => r.tag === 26 && r.data.length >= 2)
    .map((r) => r.data.subarray(2, 2 + r.data.readUInt16LE(0) * 2).toString("utf16le"));
}
const HEAD_STYLE = /^(개요\s?[1-3]$|제목|큰\s?제목|대제목|중제목|소제목)|^(heading|outline\s?[1-3]$)/i;

const ctrlId = (d: Buffer) => (d.length >= 4 ? String.fromCharCode(d[3], d[2], d[1], d[0]) : "");
/** 머리말, 꼬리말, 각주, 미주, 숨은 설명 */
const SKIP = new Set(["head", "foot", "fn  ", "en  ", "tcmt"]);

function lines(recs: Rec[], styles: string[]): string[] {
  let i = 0;
  const skip = (level: number) => {
    while (i < recs.length && recs[i].level >= level) i++;
  };
  // 이 깊이의 문단들 (본문 전체, 또는 표 칸 하나: 칸이면 다음 칸 머리에서 멈춘다)
  const paras = (level: number, cell: boolean): string[] => {
    const out: string[] = [];
    while (i < recs.length && recs[i].level >= level) {
      const r = recs[i];
      if (r.level !== level || r.tag !== PARA_HEADER) {
        if (cell && r.level === level) break;
        i++;
        continue;
      }
      const style = styles[r.data[10]] ?? "";
      i++;
      let text = "";
      const after: string[] = [];
      while (i < recs.length && recs[i].level > level) {
        const c = recs[i];
        if (c.level === level + 1 && c.tag === PARA_TEXT) {
          text += paraText(c.data);
          i++;
        } else if (c.level === level + 1 && c.tag === CTRL_HEADER) {
          const id = ctrlId(c.data);
          i++;
          if (id === "tbl ") after.push(...table(level + 2));
          else if (SKIP.has(id)) skip(level + 2);
          else after.push(...inner(level + 2)); // 글상자 같은 것: 안의 글을 차례로
        } else i++;
      }
      const head = !cell && HEAD_STYLE.test(style) && text.trim() && text.trim().length <= 60;
      out.push(...(head ? ["■ " + text.trim()] : text.split("\n")), ...after);
    }
    return out;
  };
  const inner = (level: number) => {
    const out: string[] = [];
    for (; i < recs.length && recs[i].level >= level; i++) if (recs[i].tag === PARA_TEXT) out.push(...paraText(recs[i].data).split("\n"));
    return out;
  };
  const table = (level: number): string[] => {
    let cols = 0;
    const cells: { r: number; c: number; t: string }[] = [];
    while (i < recs.length && recs[i].level >= level) {
      const r = recs[i];
      if (r.level === level && r.tag === TABLE && r.data.length >= 8) {
        cols = r.data.readUInt16LE(6);
        i++;
      } else if (r.level === level && r.tag === LIST_HEADER) {
        const at = r.data.length >= 12 ? { c: r.data.readUInt16LE(8), r: r.data.readUInt16LE(10) } : { c: cells.length, r: 0 };
        i++;
        cells.push({ ...at, t: paras(level, true).map((l) => l.trim()).filter(Boolean).join(" ") });
      } else i++;
    }
    if (cols < 2) return cells.map((x) => x.t); // 한 칸짜리 표는 글을 두른 상자
    const rows = new Map<number, string[]>();
    for (const x of cells) {
      const row = rows.get(x.r) ?? [];
      row[x.c] = x.t.replace(/\t/g, " ");
      rows.set(x.r, row);
    }
    return [...rows].sort((a, b) => a[0] - b[0]).map(([, row]) => Array.from(row, (t) => t ?? "").join("\t"));
  };
  return paras(0, false);
}

/** .hwp 파일 → 글. 열 수 없으면 왜 안 되는지 알려 주는 Error */
export function hwpText(buf: Buffer): string {
  let files: Map<string, Buffer>;
  try {
    files = streams(buf);
  } catch {
    throw new Error(buf.subarray(0, 17).toString("latin1") === "HWP Document File" ? "아주 옛날 한글 파일(3.0)이라 못 읽어요. 한글에서 다시 저장해 주세요." : "한글 파일을 읽지 못했어요.");
  }
  const head = files.get("FileHeader");
  if (!head || head.subarray(0, 17).toString("latin1") !== "HWP Document File") throw new Error("한글 파일을 읽지 못했어요.");
  const flags = head.readUInt32LE(36);
  if (flags & 2) throw new Error("암호가 걸린 한글 파일이에요. 한글에서 암호를 풀고 올려 주세요.");
  if (flags & 4) throw new Error("배포용 문서라 글을 꺼낼 수 없어요. 한글에서 일반 문서로 저장해 주세요.");
  const sections = [...files.keys()]
    .filter((n) => /^BodyText\/Section\d+$/.test(n))
    .sort((a, b) => Number(a.slice(16)) - Number(b.slice(16)));
  // 압축 폭탄 막기: 풀어서 32MB 넘는 부분은 읽지 않는다 (학교 양식은 보통 1MB 안쪽)
  let budget = 32 << 20;
  const open = (b: Buffer) => {
    if (!(flags & 1)) return b;
    if (budget <= 0) throw new Error("한글 파일이 너무 커요. 글만 남기고 다시 저장해 주세요.");
    const out = inflateRawSync(b, { maxOutputLength: budget });
    budget -= out.length;
    return out;
  };
  const styles = files.has("DocInfo") ? styleNames(open(files.get("DocInfo")!)) : [];
  return sections
    .flatMap((n) => lines(records(open(files.get(n)!)), styles))
    .join("\n");
}

import JSZip from "jszip";
import { secondsOf } from "./brief";
import type { Slide } from "./deck";
import { esc } from "./paper";
import { H, W, type Ink, type Item, type TextItem, type Theme } from "./slideLayout";

/*
 * 발표를 파워포인트 파일(.pptx)로. 캔바, 구글 슬라이드, 한쇼에서도 열린다.
 * 글과 표는 고칠 수 있는 진짜 글과 표로 넣고, 그래프와 사진은 그림으로 넣는다 (캔바는 PPT 그래프를 못 읽는다).
 * 길이 단위: 1px = 9525 (EMU), 글자 크기 1px = 0.75pt
 */

export type Picture = { data: Uint8Array; ext: "png" | "jpg"; alt: string };
export type Page = { slide: Slide; items: Item[]; pics: Map<Item, Picture> };

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const FONT = '<a:latin typeface="맑은 고딕"/><a:ea typeface="맑은 고딕"/><a:cs typeface=""/>';

const e = (px: number) => Math.round(px * 9525);
const pt = (px: number) => Math.round(px * 75);
const hex = (c: string) => c.slice(1).toUpperCase();
const COLOR: Record<Ink, string> = { ink: "tx1", ink2: "tx2", accent: "accent1" };
const fill = (c: Ink, alpha = 100) => `<a:solidFill><a:schemeClr val="${COLOR[c]}">${alpha < 100 ? `<a:alpha val="${alpha * 1000}"/>` : ""}</a:schemeClr></a:solidFill>`;
const xfrm = (x: number, y: number, w: number, h: number, tag = "a:xfrm", flip = "") => `<${tag}${flip}><a:off x="${e(x)}" y="${e(y)}"/><a:ext cx="${e(w)}" cy="${e(h)}"/></${tag}>`;
const rels = (list: [string, string, string][]) => `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map(([id, type, to]) => `<Relationship Id="${id}" Type="${type.startsWith("http") ? type : `${REL}/${type}`}" Target="${to}"/>`).join("")}</Relationships>`;
const tree = (inner: string) => `<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${inner}</p:spTree>`;
const KEEP = '<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>';
/** 꾸밈 그림이라고 알린다. 화면 읽기 프로그램이 건너뛴다 */
const DECO = '<a:extLst><a:ext uri="{C183D7F6-B498-43B3-948B-1728B52AA6E4}"><adec:decorative xmlns:adec="http://schemas.microsoft.com/office/drawing/2017/decorative" val="1"/></a:ext></a:extLst>';

/** 글 상자. ph 가 있으면 파워포인트가 아는 제목·본문 자리가 된다 */
function textBox(id: number, name: string, it: TextItem, ph: string, mark?: string) {
  const algn = it.align === "center" ? "ctr" : it.align === "right" ? "r" : "l";
  const paras = it.paras.map((runs, i) => {
    const indent = it.dots ? ` marL="${e(it.size * 0.9)}" indent="${-e(it.size * 0.9)}"` : ' marL="0" indent="0"';
    const bullet = it.dots ? '<a:buClr><a:schemeClr val="accent1"/></a:buClr><a:buFont typeface="Arial"/><a:buChar char="•"/>' : "<a:buNone/>";
    const pPr = `<a:pPr${indent} algn="${algn}" latinLnBrk="0"><a:lnSpc><a:spcPct val="${Math.round((it.line / 1.33) * 100) * 1000}"/></a:lnSpc><a:spcBef><a:spcPts val="${i ? pt(it.gap ?? 0) : 0}"/></a:spcBef>${bullet}</a:pPr>`;
    const r = runs.map((x) => `<a:r><a:rPr lang="ko-KR" altLang="en-US" sz="${pt(x.size ?? it.size)}" b="${it.bold || x.color === "accent" ? 1 : 0}" dirty="0">${fill(x.color ?? it.color)}${mark && it.mark ? `<a:highlight><a:srgbClr val="${hex(mark)}"/></a:highlight>` : ""}</a:rPr><a:t>${esc(x.text)}</a:t></a:r>`);
    return `<a:p>${pPr}${r.join("")}</a:p>`;
  });
  const anchor = it.anchor === "mid" ? "ctr" : it.anchor === "bottom" ? "b" : "t";
  return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${esc(name)}"/><p:cNvSpPr${ph ? "><a:spLocks noGrp=\"1\"/></p:cNvSpPr>" : ' txBox="1"/>'}<p:nvPr>${ph}</p:nvPr></p:nvSpPr><p:spPr>${xfrm(it.x, it.y, it.w, it.h)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>${ph ? "" : "<a:noFill/>"}</p:spPr><p:txBody><a:bodyPr wrap="square" lIns="0" tIns="0" rIns="0" bIns="0" rtlCol="0" anchor="${anchor}"><a:normAutofit/></a:bodyPr><a:lstStyle/>${paras.join("") || '<a:p><a:endParaRPr lang="ko-KR"/></a:p>'}</p:txBody></p:sp>`;
}

function table(id: number, it: Extract<Item, { t: "table" }>) {
  const none = (n: string) => `<a:${n} w="0"><a:noFill/></a:${n}>`;
  const rows = it.rows.map((r, y) => {
    const cells = r.map((cell, x) => `<a:tc><a:txBody><a:bodyPr/><a:lstStyle/><a:p><a:pPr algn="${it.num[x] ? "ctr" : "l"}" latinLnBrk="0"/>${cell ? `<a:r><a:rPr lang="ko-KR" altLang="en-US" sz="${pt(it.size)}" b="${y ? 0 : 1}" dirty="0">${fill("ink")}</a:rPr><a:t>${esc(cell)}</a:t></a:r>` : `<a:endParaRPr lang="ko-KR" sz="${pt(it.size)}"/>`}</a:p></a:txBody><a:tcPr marL="${e(it.size * 0.5)}" marR="${e(it.size * 0.5)}" marT="0" marB="0" anchor="ctr">${none("lnL")}${none("lnR")}${none("lnT")}<a:lnB w="${y ? 9525 : 25400}">${fill(y ? "ink2" : "accent", y ? 35 : 100)}</a:lnB><a:noFill/></a:tcPr></a:tc>`);
    return `<a:tr h="${e(it.rowH)}">${cells.join("")}</a:tr>`;
  });
  const w = it.cols.reduce((a, b) => a + b, 0);
  return `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${id}" name="표"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr>${xfrm(it.x, it.y, w, it.rowH * it.rows.length, "p:xfrm")}<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr firstRow="1"/><a:tblGrid>${it.cols.map((c) => `<a:gridCol w="${e(c)}"/>`).join("")}</a:tblGrid>${rows.join("")}</a:tbl></a:graphicData></a:graphic></p:graphicFrame>`;
}

/** 별과 선 묶음. 한 번에 옮기거나 지울 수 있게 묶는다 */
function starGroup(id: () => number, list: Item[], glow: boolean) {
  const at = list.flatMap((it) => (it.t === "dot" ? [[it.x - it.r, it.y - it.r], [it.x + it.r, it.y + it.r]] : it.t === "line" ? [[it.x1, it.y1], [it.x2, it.y2]] : []));
  const [x0, y0, x1, y1] = [Math.min(...at.map((p) => p[0])), Math.min(...at.map((p) => p[1])), Math.max(...at.map((p) => p[0])), Math.max(...at.map((p) => p[1]))];
  const box = `<a:off x="${e(x0)}" y="${e(y0)}"/><a:ext cx="${e(x1 - x0)}" cy="${e(y1 - y0)}"/>`;
  const group = id();
  const inner = list.map((it) => {
    if (it.t === "dot") {
      const shine = it.on && glow && it.r > 3 ? `<a:effectLst><a:glow rad="${e(it.r * 1.4)}"><a:schemeClr val="accent1"><a:alpha val="35000"/></a:schemeClr></a:glow></a:effectLst>` : "";
      return `<p:sp><p:nvSpPr><p:cNvPr id="${id()}" name="별"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>${xfrm(it.x - it.r, it.y - it.r, it.r * 2, it.r * 2)}<a:prstGeom prst="ellipse"><a:avLst/></a:prstGeom>${it.on ? fill(glow ? "ink" : "accent") : fill("ink2", 45)}<a:ln><a:noFill/></a:ln>${shine}</p:spPr></p:sp>`;
    }
    if (it.t !== "line") return "";
    const flip = `${it.x2 < it.x1 ? ' flipH="1"' : ""}${it.y2 < it.y1 ? ' flipV="1"' : ""}`;
    return `<p:cxnSp><p:nvCxnSpPr><p:cNvPr id="${id()}" name="선"/><p:cNvCxnSpPr/><p:nvPr/></p:nvCxnSpPr><p:spPr>${xfrm(Math.min(it.x1, it.x2), Math.min(it.y1, it.y2), Math.abs(it.x2 - it.x1), Math.abs(it.y2 - it.y1), "a:xfrm", flip)}<a:prstGeom prst="line"><a:avLst/></a:prstGeom><a:ln w="${e(it.w)}">${it.on ? fill("accent", 80) : fill("ink2", 25)}</a:ln></p:spPr></p:cxnSp>`;
  });
  return `<p:grpSp><p:nvGrpSpPr><p:cNvPr id="${group}" name="별자리">${DECO}</p:cNvPr><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm>${box}${box.replace("a:off", "a:chOff").replace("a:ext", "a:chExt")}</a:xfrm></p:grpSpPr>${inner.join("")}</p:grpSp>`;
}

export async function makePptx(pages: Page[], theme: Theme, back: { data: Uint8Array; ext: string } | null, info: { title: string; author: string }): Promise<Blob> {
  const zip = new JSZip();
  const types = new Map<string, string>();
  const add = (name: string, data: string | Uint8Array) => zip.file(name, data, { createFolders: false, compression: typeof data === "string" ? "DEFLATE" : "STORE" });
  const put = (name: string, xml: string, type = "") => {
    add(name, xml);
    if (type) types.set(`/${name}`, `application/vnd.openxmlformats-officedocument.${type}+xml`);
  };
  if (back) add(`ppt/media/back.${back.ext}`, back.data);

  /* ---------- 색, 글꼴, 틀 ---------- */
  const c = theme.chart.colors;
  const [first, ...more] = [theme.mark ? c[0] : theme.accent, ...c.filter((x) => x !== theme.accent)];
  const pair = theme.dark ? { dk1: theme.bg, lt1: theme.ink, dk2: theme.chart.grid, lt2: theme.ink2 } : { dk1: theme.ink, lt1: theme.bg, dk2: theme.ink2, lt2: "#eef1f8" };
  const colors = { ...pair, accent1: theme.mark ? theme.accent : first, accent2: more[0], accent3: more[1], accent4: more[2], accent5: more[3], accent6: more[4], hlink: theme.accent, folHlink: theme.ink2 };
  const solid = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
  const themeXml = (name: string, cs: Record<string, string>) =>
    `${XML}<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="${name}"><a:themeElements><a:clrScheme name="${name}">${Object.entries(cs).map(([k, v]) => `<a:${k}><a:srgbClr val="${hex(v)}"/></a:${k}>`).join("")}</a:clrScheme><a:fontScheme name="맑은 고딕"><a:majorFont>${FONT}</a:majorFont><a:minorFont>${FONT}</a:minorFont></a:fontScheme><a:fmtScheme name="글자리"><a:fillStyleLst>${solid.repeat(3)}</a:fillStyleLst><a:lnStyleLst>${[6350, 12700, 19050].map((w) => `<a:ln w="${w}">${solid}</a:ln>`).join("")}</a:lnStyleLst><a:effectStyleLst>${"<a:effectStyle><a:effectLst/></a:effectStyle>".repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${solid.repeat(3)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;
  put("ppt/theme/theme1.xml", themeXml(`글자리 ${theme.name}`, colors), "theme");
  put("ppt/theme/theme2.xml", themeXml("발표자 노트", { ...colors, dk1: "#000000", lt1: "#ffffff", dk2: "#444444", lt2: "#eeeeee" }), "theme");

  const map = (dark: boolean) => `<p:clrMap ${dark ? 'bg1="dk1" tx1="lt1" bg2="dk2" tx2="lt2"' : 'bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2"'} accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>`;
  const level = (n: number, size: number, more: string, bold = 0) => `<a:lvl${n}pPr algn="l" defTabSz="914400" rtl="0" eaLnBrk="1" latinLnBrk="0" hangingPunct="1"${more}<a:defRPr sz="${size}" b="${bold}" kern="1200"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+m${bold ? "j" : "n"}-lt"/><a:ea typeface="+m${bold ? "j" : "n"}-ea"/><a:cs typeface="+m${bold ? "j" : "n"}-cs"/></a:defRPr></a:lvl${n}pPr>`;
  const nine = (f: (n: number) => string) => Array.from({ length: 9 }, (_, i) => f(i + 1)).join("");
  const ph = (id: number, name: string, type: string, [x, y, w, h]: number[], prompt: string, body = "") =>
    `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name}"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph ${type}/></p:nvPr></p:nvSpPr><p:spPr>${xfrm(x, y, w, h)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr vert="horz" lIns="0" tIns="0" rIns="0" bIns="0" rtlCol="0" ${body}><a:normAutofit/></a:bodyPr><a:lstStyle/><a:p><a:r><a:rPr lang="ko-KR" altLang="en-US"/><a:t>${prompt}</a:t></a:r></a:p></p:txBody></p:sp>`;
  const TITLE = [88, 72, 1104, 62];
  const BODY = [88, 180, 1104, 424];
  const bg = back ? '<p:bg><p:bgPr><a:blipFill dpi="0" rotWithShape="1"><a:blip r:embed="rId5"/><a:srcRect/><a:stretch><a:fillRect/></a:stretch></a:blipFill><a:effectLst/></p:bgPr></p:bg>' : '<p:bg><p:bgPr><a:solidFill><a:schemeClr val="bg1"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>';
  put(
    "ppt/slideMasters/slideMaster1.xml",
    `${XML}<p:sldMaster ${NS}><p:cSld>${bg}${tree(ph(2, "제목", 'type="title"', TITLE, "제목") + ph(3, "본문", 'type="body" idx="1"', BODY, "글"))}</p:cSld>${map(theme.dark)}<p:sldLayoutIdLst>${[1, 2, 3].map((n) => `<p:sldLayoutId id="${2147483648 + n}" r:id="rId${n}"/>`).join("")}</p:sldLayoutIdLst><p:txStyles><p:titleStyle>${level(1, 3600, "><a:lnSpc><a:spcPct val=\"96000\"/></a:lnSpc><a:spcBef><a:spcPct val=\"0\"/></a:spcBef><a:buNone/>", 1)}</p:titleStyle><p:bodyStyle>${nine((n) => level(n, n === 1 ? 2700 : 2400, ` marL="${330000 * n}" indent="-330000"><a:lnSpc><a:spcPct val="105000"/></a:lnSpc><a:spcBef><a:spcPts val="${n === 1 ? 1500 : 600}"/></a:spcBef><a:buClr><a:schemeClr val="accent1"/></a:buClr><a:buFont typeface="Arial"/><a:buChar char="•"/>`))}</p:bodyStyle><p:otherStyle>${nine((n) => level(n, 1800, ">"))}</p:otherStyle></p:txStyles></p:sldMaster>`,
    "presentationml.slideMaster",
  );
  put("ppt/slideMasters/_rels/slideMaster1.xml.rels", rels([...[1, 2, 3].map((n): [string, string, string] => [`rId${n}`, "slideLayout", `../slideLayouts/slideLayout${n}.xml`]), ["rId4", "theme", "../theme/theme1.xml"], ...(back ? [["rId5", "image", `../media/back.${back.ext}`] as [string, string, string]] : [])]));
  const layouts: [string, string, string][] = [
    ["title", "첫 장", ph(2, "제목", 'type="ctrTitle"', [88, 96, 700, 330], "제목", 'anchor="b"') + ph(3, "부제목", 'type="subTitle" idx="1"', [88, 456, 700, 170], "이름과 과목")],
    ["obj", "제목과 글", ph(2, "제목", 'type="title"', TITLE, "제목") + ph(3, "본문", 'idx="1"', BODY, "글")],
    ["titleOnly", "제목만", ph(2, "제목", 'type="title"', TITLE, "제목")],
  ];
  layouts.forEach(([type, name, inner], i) => {
    put(`ppt/slideLayouts/slideLayout${i + 1}.xml`, `${XML}<p:sldLayout ${NS} type="${type}" preserve="1"><p:cSld name="${name}">${tree(inner)}</p:cSld>${KEEP}</p:sldLayout>`, "presentationml.slideLayout");
    put(`ppt/slideLayouts/_rels/slideLayout${i + 1}.xml.rels`, rels([["rId1", "slideMaster", "../slideMasters/slideMaster1.xml"]]));
  });
  const noteBody = (inner: string, id: string) => `<p:sp><p:nvSpPr><p:cNvPr id="3" name="노트"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" ${id}/></p:nvPr></p:nvSpPr><p:spPr>${id.includes("sz") ? '<a:xfrm><a:off x="685800" y="4400550"/><a:ext cx="5486400" cy="3600450"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>' : ""}</p:spPr><p:txBody><a:bodyPr/><a:lstStyle/>${inner}</p:txBody></p:sp>`;
  const noteImg = (id: string) => `<p:sp><p:nvSpPr><p:cNvPr id="2" name="슬라이드"/><p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg"${id}/></p:nvPr></p:nvSpPr><p:spPr>${id ? '<a:xfrm><a:off x="685800" y="1143000"/><a:ext cx="5486400" cy="3086100"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/><a:ln w="12700"><a:solidFill><a:prstClr val="black"/></a:solidFill></a:ln>' : ""}</p:spPr></p:sp>`;
  put("ppt/notesMasters/notesMaster1.xml", `${XML}<p:notesMaster ${NS}><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg>${tree(noteImg(' idx="2"') + noteBody('<a:p><a:r><a:rPr lang="ko-KR"/><a:t>대본</a:t></a:r></a:p>', 'sz="quarter" idx="3"'))}</p:cSld>${map(false)}<p:notesStyle>${nine((n) => level(n, 1400, ">"))}</p:notesStyle></p:notesMaster>`, "presentationml.notesMaster");
  put("ppt/notesMasters/_rels/notesMaster1.xml.rels", rels([["rId1", "theme", "../theme/theme2.xml"]]));

  /* ---------- 한 장씩 ---------- */
  pages.forEach(({ slide, items, pics }, i) => {
    const n = i + 1;
    let last = 1;
    const id = () => ++last;
    const links: [string, string, string][] = [];
    const cover = slide.look === "title" || slide.look === "end";
    let body = cover || slide.look === "text" || slide.look === "refs"; // 이 장의 첫 글 상자는 본문 자리에 넣는다
    const layout = cover ? 1 : body ? 2 : 3;
    const out: string[] = [];
    for (let k = 0; k < items.length; k++) {
      const it = items[k];
      if (it.t === "text") {
        const isBody: boolean = it.role === "body" && body;
        if (isBody) body = false;
        const slot = it.role === "title" ? `<p:ph type="${cover ? "ctrTitle" : "title"}"/>` : isBody ? `<p:ph ${cover ? 'type="subTitle" ' : ""}idx="1"/>` : "";
        out.push(textBox(id(), it.role === "title" ? "제목" : it.role === "body" ? "글" : "작은 글", it, slot, theme.mark));
      } else if (it.t === "table") out.push(table(id(), it));
      else if (it.t === "pic") {
        const pic = pics.get(it);
        if (!pic) continue;
        const rid = `rId${links.length + 3}`;
        const file = `s${n}-${links.length + 1}.${pic.ext}`;
        add(`ppt/media/${file}`, pic.data);
        links.push([rid, "image", `../media/${file}`]);
        out.push(`<p:pic><p:nvPicPr><p:cNvPr id="${id()}" name="${it.pic.t === "chart" ? "그래프" : "사진"}" descr="${esc(pic.alt)}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>${xfrm(it.x, it.y, it.w, it.h)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`);
      } else {
        let end = k;
        while (items[end + 1]?.t === "dot" || items[end + 1]?.t === "line") end++;
        out.push(starGroup(id, items.slice(k, end + 1), theme.dark));
        k = end;
      }
    }
    put(`ppt/slides/slide${n}.xml`, `${XML}<p:sld ${NS}><p:cSld>${tree(out.join(""))}</p:cSld>${KEEP}<p:transition spd="med"><p:fade/></p:transition></p:sld>`, "presentationml.slide");
    put(`ppt/slides/_rels/slide${n}.xml.rels`, rels([["rId1", "slideLayout", `../slideLayouts/slideLayout${layout}.xml`], ["rId2", "notesSlide", `../notesSlides/notesSlide${n}.xml`], ...links]));
    const head = [slide.who, slide.script && `약 ${secondsOf(slide.script)}초`].filter(Boolean).join(", ");
    const note = [head && `[${head}]`, ...slide.script.split("\n")].filter(Boolean).map((l) => `<a:p><a:r><a:rPr lang="ko-KR" altLang="en-US"/><a:t>${esc(l)}</a:t></a:r></a:p>`).join("");
    put(`ppt/notesSlides/notesSlide${n}.xml`, `${XML}<p:notes ${NS}><p:cSld>${tree(noteImg("") + noteBody(note || '<a:p><a:endParaRPr lang="ko-KR"/></a:p>', 'idx="1"'))}</p:cSld>${KEEP}</p:notes>`, "presentationml.notesSlide");
    put(`ppt/notesSlides/_rels/notesSlide${n}.xml.rels`, rels([["rId1", "notesMaster", "../notesMasters/notesMaster1.xml"], ["rId2", "slide", `../slides/slide${n}.xml`]]));
  });

  /* ---------- 묶기 ---------- */
  const count = pages.length;
  put(
    "ppt/presentation.xml",
    `${XML}<p:presentation ${NS} saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:notesMasterIdLst><p:notesMasterId r:id="rId2"/></p:notesMasterIdLst><p:sldIdLst>${pages.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${10 + i}"/>`).join("")}</p:sldIdLst><p:sldSz cx="${e(W)}" cy="${e(H)}"/><p:notesSz cx="6858000" cy="9144000"/><p:defaultTextStyle>${nine((n) => level(n, 1800, ">"))}</p:defaultTextStyle></p:presentation>`,
    "presentationml.presentation.main",
  );
  put("ppt/_rels/presentation.xml.rels", rels([["rId1", "slideMaster", "slideMasters/slideMaster1.xml"], ["rId2", "notesMaster", "notesMasters/notesMaster1.xml"], ["rId3", "presProps", "presProps.xml"], ["rId4", "viewProps", "viewProps.xml"], ["rId5", "theme", "theme/theme1.xml"], ["rId6", "tableStyles", "tableStyles.xml"], ...pages.map((_, i): [string, string, string] => [`rId${10 + i}`, "slide", `slides/slide${i + 1}.xml`])]));
  put("ppt/presProps.xml", `${XML}<p:presentationPr ${NS}/>`, "presentationml.presProps");
  put("ppt/viewProps.xml", `${XML}<p:viewPr ${NS}/>`, "presentationml.viewProps");
  put("ppt/tableStyles.xml", `${XML}<a:tblStyleLst xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" def="{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}"/>`, "presentationml.tableStyles");
  const now = new Date().toISOString().slice(0, 19) + "Z";
  add("docProps/core.xml", `${XML}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(info.title)}</dc:title><dc:creator>${esc(info.author)}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`);
  add("docProps/app.xml", `${XML}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>글자리</Application><Slides>${count}</Slides><Notes>${count}</Notes></Properties>`);
  add("_rels/.rels", rels([["rId1", "officeDocument", "ppt/presentation.xml"], ["rId2", "http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties", "docProps/core.xml"], ["rId3", "extended-properties", "docProps/app.xml"]]));
  add("[Content_Types].xml", `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpg" ContentType="image/jpeg"/>${[...types].map(([n, t]) => `<Override PartName="${n}" ContentType="${t}"/>`).join("")}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`);
  return zip.generateAsync({ type: "blob", mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation", compression: "DEFLATE" });
}

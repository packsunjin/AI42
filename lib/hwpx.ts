import JSZip from "jszip";
import { esc, names, widthOf, type Cover, type Paper, type Pic, type Pics } from "./paper";
import { CELL, flowOf, looksOf, type Flow, type Look, type LookId } from "./pages";

/*
 * 완성본을 한글 파일(.hwpx)로. HWPX 는 zip 안에 XML 이 든 공개 규격(KS X 6101, OWPML)이다.
 * 한글은 글자 모양·문단 모양을 번호가 아니라 놓인 차례로 찾으니, id 는 늘 배열 자리와 같아야 한다.
 * 길이 단위는 HWPUNIT: 1pt = 100
 */

const NS =
  'xmlns:ha="http://www.hancom.co.kr/hwpml/2011/app" xmlns:hp="http://www.hancom.co.kr/hwpml/2011/paragraph" xmlns:hp10="http://www.hancom.co.kr/hwpml/2016/paragraph" xmlns:hs="http://www.hancom.co.kr/hwpml/2011/section" xmlns:hc="http://www.hancom.co.kr/hwpml/2011/core" xmlns:hh="http://www.hancom.co.kr/hwpml/2011/head" xmlns:hhs="http://www.hancom.co.kr/hwpml/2011/history" xmlns:hm="http://www.hancom.co.kr/hwpml/2011/master-page" xmlns:hpf="http://www.hancom.co.kr/schema/2011/hpf" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:opf="http://www.idpf.org/2007/opf/" xmlns:ooxmlchart="http://www.hancom.co.kr/hwpml/2016/ooxmlchart" xmlns:hwpunitchar="http://www.hancom.co.kr/hwpml/2016/HwpUnitChar" xmlns:epub="http://www.idpf.org/2007/ops" xmlns:config="urn:oasis:names:tc:opendocument:xmlns:config:1.0"';
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes" ?>';

/* ---------- 글자 모양, 문단 모양 ---------- */

const LANGS = ["hangul", "latin", "hanja", "japanese", "other", "symbol", "user"];
const each = (v: number) => LANGS.map((l) => `${l}="${v}"`).join(" ");
const charXml = (l: Look, font: number, id: number) =>
  `<hh:charPr id="${id}" height="${Math.round(l.size * 100)}" textColor="#000000" shadeColor="none" useFontSpace="0" useKerning="0" symMark="NONE" borderFillIDRef="2"><hh:fontRef ${each(font)}/><hh:ratio ${each(100)}/><hh:spacing ${each(0)}/><hh:relSz ${each(100)}/><hh:offset ${each(0)}/>${l.bold ? "<hh:bold/>" : ""}<hh:underline type="NONE" shape="SOLID" color="#000000"/><hh:strikeout shape="NONE" color="#000000"/><hh:outline type="NONE"/><hh:shadow type="NONE" color="#C0C0C0" offsetX="10" offsetY="10"/></hh:charPr>`;
const ALIGN = { both: "JUSTIFY", left: "LEFT", center: "CENTER", right: "RIGHT" };
/** 여백은 두 벌로 적는다. 새 한글은 case 를, 옛 한글은 두 배 단위인 default 를 읽는다 */
const paraXml = (l: Look, id: number) => {
  const m = (k: number) =>
    `<hh:margin>${[["intent", l.first], ["left", l.left], ["right", 0], ["prev", l.before], ["next", l.after]].map(([n, v]) => `<hc:${n} value="${Math.round(Number(v ?? 0) * 100 * k)}" unit="HWPUNIT"/>`).join("")}</hh:margin><hh:lineSpacing type="PERCENT" value="${Math.round(l.line * 100)}" unit="HWPUNIT"/>`;
  return `<hh:paraPr id="${id}" tabPrIDRef="0" condense="0" fontLineHeight="0" snapToGrid="1" suppressLineNumbers="0" checked="0" textDir="LTR"><hh:align horizontal="${ALIGN[l.align ?? "left"]}" vertical="BASELINE"/><hh:heading type="NONE" idRef="0" level="0"/><hh:breakSetting breakLatinWord="KEEP_WORD" breakNonLatinWord="KEEP_WORD" widowOrphan="0" keepWithNext="${l.keep ? 1 : 0}" keepLines="0" pageBreakBefore="0" lineWrap="BREAK"/><hh:autoSpacing eAsianEng="0" eAsianNum="0"/><hp:switch><hp:case hp:required-namespace="http://www.hancom.co.kr/hwpml/2016/HwpUnitChar">${m(1)}</hp:case><hp:default>${m(2)}</hp:default></hp:switch><hh:border borderFillIDRef="2" offsetLeft="0" offsetRight="0" offsetTop="0" offsetBottom="0" connect="0" ignoreMargin="0"/></hh:paraPr>`;
};
const borderXml = (id: number, line: "NONE" | "SOLID", fill = "") =>
  `<hh:borderFill id="${id}" threeD="0" shadow="0" centerLine="NONE" breakCellSeparateLine="0"><hh:slash type="NONE" Crooked="0" isCounter="0"/><hh:backSlash type="NONE" Crooked="0" isCounter="0"/>${["left", "right", "top", "bottom"].map((s) => `<hh:${s}Border type="${line}" width="0.12 mm" color="#000000"/>`).join("")}<hh:diagonal type="SOLID" width="0.1 mm" color="#000000"/>${fill ? `<hc:fillBrush><hc:winBrush faceColor="${fill}" hatchColor="#999999" alpha="0"/></hc:fillBrush>` : ""}</hh:borderFill>`;

/** 모양마다 글자 모양, 문단 모양, 스타일을 하나씩 만든다. 셋 다 번호가 같다 */
function headerXml(looks: Look[], cover: Cover) {
  const face = (id: number, name: string) => `<hh:font id="${id}" face="${name}" type="TTF" isEmbedded="0"><hh:typeInfo familyType="FCAT_GOTHIC" weight="6" proportion="4" contrast="0" strokeVariation="1" armStyle="1" letterform="1" midline="1" xHeight="1"/></hh:font>`;
  const list = (tag: string, xs: string[]) => `<hh:${tag} itemCnt="${xs.length}">${xs.join("")}</hh:${tag}>`;
  const heads = ["DIGIT:^1.", "HANGUL_SYLLABLE:^2.", "DIGIT:^3)", "HANGUL_SYLLABLE:^4)", "DIGIT:(^5)", "HANGUL_SYLLABLE:(^6)", "CIRCLED_DIGIT:^7"].map((x, i) => {
    const [format, mark] = x.split(":");
    return `<hh:paraHead start="1" level="${i + 1}" align="LEFT" useInstWidth="1" autoIndent="1" widthAdjust="0" textOffsetType="PERCENT" textOffset="50" numFormat="${format}" charPrIDRef="4294967295" checkable="0">${mark}</hh:paraHead>`;
  });
  return (
    `${XML}<hh:head ${NS} version="1.5" secCnt="1"><hh:beginNum page="1" footnote="1" endnote="1" pic="1" tbl="1" equation="1"/><hh:refList>` +
    list("fontfaces", LANGS.map((l) => `<hh:fontface lang="${l.toUpperCase()}" fontCnt="2">${face(0, "함초롬돋움")}${face(1, "함초롬바탕")}</hh:fontface>`)) +
    list("borderFills", [borderXml(1, "NONE"), borderXml(2, "NONE", "none"), borderXml(3, "SOLID"), borderXml(4, "SOLID", "#EEF1F8")]) +
    list("charProperties", looks.map((l, i) => charXml(l, l.gothic || cover.font === "dotum" ? 0 : 1, i))) +
    `<hh:tabProperties itemCnt="1"><hh:tabPr id="0" autoTabLeft="0" autoTabRight="0"/></hh:tabProperties>` +
    `<hh:numberings itemCnt="1"><hh:numbering id="1" start="0">${heads.join("")}</hh:numbering></hh:numberings>` +
    list("paraProperties", looks.map(paraXml)) +
    list("styles", looks.map((l, i) => `<hh:style id="${i}" type="PARA" name="${l.name}" engName="${i ? "" : "Normal"}" paraPrIDRef="${i}" charPrIDRef="${i}" nextStyleIDRef="${l.level === undefined ? i : 0}" langID="1042" lockForm="0"/>`)) +
    `</hh:refList><hh:compatibleDocument targetProgram="HWP201X"><hh:layoutCompatibility/></hh:compatibleDocument><hh:docOption><hh:linkinfo path="" pageInherit="0" footnoteInherit="0"/></hh:docOption><hh:trackchageConfig flags="56"/></hh:head>`
  );
}

/* ---------- 본문 ---------- */

const note = (tag: string, len: string, belowLine: string, place: string) =>
  `<hp:${tag}><hp:autoNumFormat type="DIGIT" userChar="" prefixChar="" suffixChar=")" supscript="0"/><hp:noteLine length="${len}" type="SOLID" width="0.12 mm" color="#000000"/><hp:noteSpacing betweenNotes="${belowLine}" belowLine="567" aboveLine="850"/><hp:numbering type="CONTINUOUS" newNum="1"/><hp:placement place="${place}" beneathText="0"/></hp:${tag}>`;
const SECTION =
  '<hp:secPr id="" textDirection="HORIZONTAL" spaceColumns="1134" tabStop="8000" tabStopVal="4000" tabStopUnit="HWPUNIT" outlineShapeIDRef="1" memoShapeIDRef="0" textVerticalWidthHead="0" masterPageCnt="0"><hp:grid lineGrid="0" charGrid="0" wonggojiFormat="0"/><hp:startNum pageStartsOn="BOTH" page="0" pic="0" tbl="0" equation="0"/><hp:visibility hideFirstHeader="0" hideFirstFooter="0" hideFirstMasterPage="0" border="SHOW_ALL" fill="SHOW_ALL" hideFirstPageNum="0" hideFirstEmptyLine="0" showLineNumber="0"/><hp:lineNumberShape restartType="0" countBy="0" distance="0" startNumber="0"/><hp:pagePr landscape="WIDELY" width="59528" height="84186" gutterType="LEFT_ONLY"><hp:margin header="4252" footer="4252" gutter="0" left="8504" right="8504" top="5668" bottom="4252"/></hp:pagePr>' +
  note("footNotePr", "-1", "283", "EACH_COLUMN") + note("endNotePr", "14692344", "0", "END_OF_DOCUMENT") +
  ["BOTH", "EVEN", "ODD"].map((t) => `<hp:pageBorderFill type="${t}" borderFillIDRef="1" textBorder="PAPER" headerInside="0" footerInside="0" fillArea="PAPER"><hp:offset left="1417" right="1417" top="1417" bottom="1417"/></hp:pageBorderFill>`).join("") +
  '</hp:secPr><hp:ctrl><hp:colPr id="" type="NEWSPAPER" layout="LEFT" colCount="1" sameSz="1" sameGap="0"/></hp:ctrl><hp:ctrl><hp:pageNum pos="BOTTOM_CENTER" formatType="DIGIT" sideChar="-"/></hp:ctrl>';

export async function makeHwpx(paper: Paper, cover: Cover, pics: Pics, plain: string): Promise<Blob> {
  const looks = looksOf(cover);
  const at = Object.fromEntries(Object.keys(looks).map((k, i) => [k, i])) as Record<LookId, number>;
  let id = 1;
  const run = (look: LookId, inner: string) => `<hp:run charPrIDRef="${at[look]}">${inner}</hp:run>`;
  const raw = (look: LookId, runs: string, page = false) =>
    `<hp:p id="${id++}" paraPrIDRef="${at[look]}" styleIDRef="${at[look]}" pageBreak="${page ? 1 : 0}" columnBreak="0" merged="0">${runs}</hp:p>`;
  const para = (look: LookId, text: string) => raw(look, run(look, text ? `<hp:t>${esc(text)}</hp:t>` : "<hp:t/>"));
  const pos = (inline: boolean, h: string) => `<hp:pos treatAsChar="${inline ? 1 : 0}" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" horzAlign="${h}" vertOffset="0" horzOffset="0"/>`;
  let z = 0;

  function table(f: Extract<Flow, { t: "table" }>) {
    const { rows } = f;
    const total = Math.round(f.width * 100);
    const widths = f.shares.map((s) => Math.floor(s * total));
    widths[widths.length - 1] += total - widths.reduce((a, b) => a + b, 0);
    const { size, line } = looks.cell;
    // 높이는 어림만 적는다. 글이 더 길면 한글이 늘린다
    const heights = rows.map((r) => Math.round((Math.max(...r.map((cell, c) => cell.split("\n").reduce((n, l) => n + Math.max(1, Math.ceil((widthOf(l) * size) / (widths[c] / 100 - 2 * CELL.x))), 0))) * size * line + 2 * CELL.y) * 100));
    const body = rows.map((r, y) => {
      const cells = r.map((cell, x) => {
        const head = f.side ? x === 0 : y === 0;
        const lines = cell.split("\n").map((l) => para(head ? "head" : f.left[x] ? "cellLeft" : "cell", l)).join("");
        return `<hp:tc name="" header="${!f.side && y === 0 ? 1 : 0}" hasMargin="0" protect="0" editable="0" dirty="0" borderFillIDRef="${head ? 4 : 3}"><hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="CENTER" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">${lines}</hp:subList><hp:cellAddr colAddr="${x}" rowAddr="${y}"/><hp:cellSpan colSpan="1" rowSpan="1"/><hp:cellSz width="${widths[x]}" height="${heights[y]}"/><hp:cellMargin left="${CELL.x * 100}" right="${CELL.x * 100}" top="${CELL.y * 100}" bottom="${CELL.y * 100}"/></hp:tc>`;
      });
      return `<hp:tr>${cells.join("")}</hp:tr>`;
    });
    return `<hp:tbl id="${1_000_000 + id++}" zOrder="${z++}" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="1" rowCnt="${rows.length}" colCnt="${rows[0].length}" cellSpacing="0" borderFillIDRef="3" noAdjust="0"><hp:sz width="${total}" widthRelTo="ABSOLUTE" height="${heights.reduce((a, b) => a + b, 0)}" heightRelTo="ABSOLUTE" protect="0"/>${pos(false, "CENTER")}<hp:outMargin left="0" right="0" top="0" bottom="0"/><hp:inMargin left="${CELL.x * 100}" right="${CELL.x * 100}" top="${CELL.y * 100}" bottom="${CELL.y * 100}"/>${body.join("")}</hp:tbl>`;
  }

  const bins: { name: string; pic: Pic }[] = [];
  function picture(pic: Pic, w: number, h: number) {
    [w, h] = [Math.round(w * 100), Math.round(h * 100)];
    const name = `image${bins.length + 1}`;
    bins.push({ name, pic });
    const n = 1_000_000 + id++;
    const one = 'e1="1" e2="0" e3="0" e4="0" e5="1" e6="0"';
    return `<hp:pic id="${n}" zOrder="${z++}" numberingType="PICTURE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" href="" groupLevel="0" instid="${n}" reverse="0"><hp:offset x="0" y="0"/><hp:orgSz width="${w}" height="${h}"/><hp:curSz width="${w}" height="${h}"/><hp:flip horizontal="0" vertical="0"/><hp:rotationInfo angle="0" centerX="${Math.round(w / 2)}" centerY="${Math.round(h / 2)}" rotateimage="1"/><hp:renderingInfo><hc:transMatrix ${one}/><hc:scaMatrix ${one}/><hc:rotMatrix ${one}/></hp:renderingInfo><hp:imgRect><hc:pt0 x="0" y="0"/><hc:pt1 x="${w}" y="0"/><hc:pt2 x="${w}" y="${h}"/><hc:pt3 x="0" y="${h}"/></hp:imgRect><hp:imgClip left="0" right="${w}" top="0" bottom="${h}"/><hp:inMargin left="0" right="0" top="0" bottom="0"/><hp:imgDim dimwidth="${w}" dimheight="${h}"/><hc:img binaryItemIDRef="${name}" bright="0" contrast="0" effect="REAL_PIC" alpha="0"/><hp:effects/><hp:sz width="${w}" widthRelTo="ABSOLUTE" height="${h}" heightRelTo="ABSOLUTE" protect="0"/>${pos(true, "LEFT")}<hp:outMargin left="0" right="0" top="0" bottom="0"/><hp:shapeComment/></hp:pic>`;
  }

  const flow = flowOf(paper, cover, (b) => pics.get(b));
  const out: string[] = [];
  let page = false; // 다음 문단은 새 쪽에서, 쪽 번호는 1부터
  for (const [i, f] of flow.entries()) {
    if (f.t === "break") {
      page = true;
      continue;
    }
    if (f.t === "text" && f.look === "gap" && flow[i - 1]?.t === "table") continue; // 표가 든 문단이 이미 그만큼 띄운다
    const start = page ? run("body", '<hp:ctrl><hp:newNum num="1" numType="PAGE"/></hp:ctrl>') : "";
    if (f.t === "text") out.push(raw(f.look, start + run(f.look, f.text ? `<hp:t>${esc(f.text)}</hp:t>` : "<hp:t/>"), page));
    else if (f.t === "table") out.push(raw("gap", start + run("gap", `${table(f)}<hp:t/>`), page));
    else out.push(raw("fig", start + run("fig", `${picture(pics.get(f.block)!, f.w, f.h)}<hp:t/>`), page));
    page = false;
  }
  // 첫 문단의 첫 조각에 쪽 모양이 들어간다. 표지에는 쪽 번호를 숨긴다
  const hide = '<hp:ctrl><hp:pageHiding hideHeader="0" hideFooter="0" hideMasterPage="0" hideBorder="0" hideFill="0" hidePageNum="1"/></hp:ctrl>';
  if (!out.length) out.push(para("body", ""));
  out[0] = out[0].replace(/^<hp:p [^>]*>/, (m) => m + run("body", SECTION + (cover.look === "page" ? hide : "")));

  const now = new Date();
  const meta = (name: string, v: string) => (v ? `<opf:meta name="${name}" content="text">${esc(v)}</opf:meta>` : `<opf:meta name="${name}" content="text"/>`);
  const who = names(cover).join(", ");
  const hpf =
    `${XML}<opf:package ${NS} version="" unique-identifier="" id=""><opf:metadata><opf:title>${esc(paper.title)}</opf:title><opf:language>ko</opf:language>${meta("creator", who)}${meta("subject", cover.subject)}${meta("description", "")}${meta("lastsaveby", who)}${meta("CreatedDate", now.toISOString().replace(/\.\d+/, ""))}${meta("ModifiedDate", now.toISOString().replace(/\.\d+/, ""))}${meta("date", now.toLocaleString("ko-KR", { dateStyle: "full", timeStyle: "medium" }))}${meta("keyword", "")}</opf:metadata><opf:manifest><opf:item id="header" href="Contents/header.xml" media-type="application/xml"/><opf:item id="section0" href="Contents/section0.xml" media-type="application/xml"/><opf:item id="settings" href="settings.xml" media-type="application/xml"/>` +
    bins.map((b) => `<opf:item id="${b.name}" href="BinData/${b.name}.${b.pic.ext}" media-type="image/${b.pic.ext === "jpg" ? "jpg" : "png"}" isEmbeded="1"/>`).join("") +
    `</opf:manifest><opf:spine><opf:itemref idref="header" linear="yes"/><opf:itemref idref="section0" linear="yes"/></opf:spine></opf:package>`;

  const zip = new JSZip();
  const put = (path: string, data: string | Uint8Array, store = false) => zip.file(path, data, { createFolders: false, compression: store ? "STORE" : "DEFLATE" });
  put("mimetype", "application/hwp+zip", true); // 맨 앞에, 압축하지 않고
  put("version.xml", `${XML}<hv:HCFVersion xmlns:hv="http://www.hancom.co.kr/hwpml/2011/version" tagetApplication="WORDPROCESSOR" major="5" minor="1" micro="1" buildNumber="0" os="1" xmlVersion="1.5" application="Hancom Office Hangul" appVersion="13, 0, 0, 1408 WIN32LEWindows_10"/>`);
  put("settings.xml", `${XML}<ha:HWPApplicationSetting xmlns:ha="http://www.hancom.co.kr/hwpml/2011/app" xmlns:config="urn:oasis:names:tc:opendocument:xmlns:config:1.0"><ha:CaretPosition listIDRef="0" paraIDRef="0" pos="0"/></ha:HWPApplicationSetting>`);
  put("Contents/header.xml", headerXml(Object.values(looks), cover));
  put("Contents/section0.xml", `${XML}<hs:sec ${NS}>${out.join("")}</hs:sec>`);
  put("Contents/content.hpf", hpf);
  put("Preview/PrvText.txt", plain.slice(0, 1000).replace(/\n/g, "\r\n"));
  for (const b of bins) put(`BinData/${b.name}.${b.pic.ext}`, b.pic.data, true);
  put("META-INF/container.xml", `${XML}<ocf:container xmlns:ocf="urn:oasis:names:tc:opendocument:xmlns:container" xmlns:hpf="http://www.hancom.co.kr/schema/2011/hpf"><ocf:rootfiles><ocf:rootfile full-path="Contents/content.hpf" media-type="application/hwpml-package+xml"/><ocf:rootfile full-path="Preview/PrvText.txt" media-type="text/plain"/><ocf:rootfile full-path="META-INF/container.rdf" media-type="application/rdf+xml"/></ocf:rootfiles></ocf:container>`);
  const has = (about: string, path: string) => `<rdf:Description rdf:about="${about}"><ns0:hasPart xmlns:ns0="http://www.hancom.co.kr/hwpml/2016/meta/pkg#" rdf:resource="${path}"/></rdf:Description>`;
  const type = (about: string, t: string) => `<rdf:Description rdf:about="${about}"><rdf:type rdf:resource="http://www.hancom.co.kr/hwpml/2016/meta/pkg#${t}"/></rdf:Description>`;
  put("META-INF/container.rdf", `${XML}<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">${has("", "Contents/header.xml")}${type("Contents/header.xml", "HeaderFile")}${has("", "Contents/section0.xml")}${type("Contents/section0.xml", "SectionFile")}${type("", "Document")}</rdf:RDF>`);
  put("META-INF/manifest.xml", `${XML}<odf:manifest xmlns:odf="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0"/>`);
  return zip.generateAsync({ type: "blob", mimeType: "application/hwp+zip" });
}

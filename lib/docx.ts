import JSZip from "jszip";
import { esc, names, type Cover, type Paper, type Pic, type Pics } from "./paper";
import { CELL, flowOf, looksOf, type Flow, type Look, type LookId } from "./pages";

/*
 * 완성본을 워드 파일(.docx)로. 구글 문서, 한컴오피스에서도 열린다.
 * 길이 단위: 1pt = 20 (twip), 그림만 1pt = 12700 (EMU)
 */

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const R = 'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const PAGE = '<w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1985" w:right="1701" w:bottom="1701" w:left="1701" w:header="851" w:footer="850" w:gutter="0"/>';

const tw = (pt: number) => Math.round(pt * 20);

export async function makeDocx(paper: Paper, cover: Cover, pics: Pics): Promise<Blob> {
  const looks = looksOf(cover);
  const gothic = "맑은 고딕";
  const body = cover.font === "dotum" ? gothic : "바탕";
  const fonts = (f: string) => `<w:rFonts w:ascii="${f}" w:hAnsi="${f}" w:eastAsia="${f}" w:cs="${f}"/>`;
  // 큰 제목은 워드가 아는 이름이라야 탐색 창과 차례에 뜬다
  const ID: Partial<Record<LookId, [string, string]>> = { h1: ["Heading1", "heading 1"], h2: ["Heading2", "heading 2"], title: ["Title", "Title"], page: ["Footer", "footer"], under: ["Caption", "caption"] };
  const idOf = (k: LookId) => ID[k]?.[0] ?? k;
  // 줄 간격은 글꼴마다 달라지지 않게 pt 로 못 박는다 (한글 파일, PDF 와 쪽수가 같아진다). 그림 줄만 빼고
  const styleXml = ([k, x]: [string, Look]) => {
    const [id, name] = ID[k as LookId] ?? [k, k === "body" ? "보고서 본문" : x.name];
    const first = x.first ?? 0;
    return `<w:style w:type="paragraph"${ID[k as LookId] ? "" : ' w:customStyle="1"'} w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr>${x.keep ? "<w:keepNext/>" : ""}<w:spacing w:before="${tw(x.before ?? 0)}" w:after="${tw(x.after ?? 0)}"${k === "fig" ? "" : ` w:line="${tw(x.size * x.line)}" w:lineRule="exact"`}/>${x.left || first ? `<w:ind w:left="${tw(x.left ?? 0)}" ${first < 0 ? `w:hanging="${tw(-first)}"` : `w:firstLine="${tw(first)}"`}/>` : ""}<w:jc w:val="${x.align ?? "left"}"/>${x.level === undefined ? "" : `<w:outlineLvl w:val="${x.level}"/>`}</w:pPr><w:rPr>${fonts(x.gothic ? gothic : body)}${x.bold ? "<w:b/><w:bCs/>" : ""}<w:sz w:val="${Math.round(x.size * 2)}"/><w:szCs w:val="${Math.round(x.size * 2)}"/></w:rPr></w:style>`;
  };
  const stylesXml = `${XML}<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr>${fonts(body)}<w:sz w:val="${cover.size * 2}"/><w:szCs w:val="${cover.size * 2}"/><w:lang w:val="en-US" w:eastAsia="ko-KR" w:bidi="ar-SA"/></w:rPr></w:rPrDefault><w:pPrDefault/></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/><w:pPr><w:autoSpaceDE w:val="0"/><w:autoSpaceDN w:val="0"/></w:pPr></w:style><w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:uiPriority w:val="99"/><w:semiHidden/><w:unhideWhenUsed/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>${Object.entries(looks).map(styleXml).join("")}</w:styles>`;

  const text = (t: string) => t.split("\n").map((l) => `<w:t xml:space="preserve">${esc(l)}</w:t>`).join("<w:br/>");
  const p = (look: LookId, t: string) => `<w:p><w:pPr><w:pStyle w:val="${idOf(look)}"/></w:pPr>${t ? `<w:r>${text(t)}</w:r>` : ""}</w:p>`;

  function table(f: Extract<Flow, { t: "table" }>) {
    const widths = f.shares.map((x) => tw(x * f.width));
    const total = widths.reduce((a, b) => a + b, 0);
    const line = (n: string) => `<w:${n} w:val="single" w:sz="4" w:space="0" w:color="000000"/>`;
    const tr = f.rows.map((r, y) => {
      const tc = r.map((cell, x) => {
        const head = f.side ? x === 0 : y === 0;
        return `<w:tc><w:tcPr><w:tcW w:w="${widths[x]}" w:type="dxa"/>${head ? '<w:shd w:val="clear" w:color="auto" w:fill="EEF1F8"/>' : ""}<w:vAlign w:val="center"/></w:tcPr>${p(head ? "head" : f.left[x] ? "cellLeft" : "cell", cell)}</w:tc>`;
      });
      return `<w:tr><w:trPr><w:cantSplit/>${!f.side && y === 0 ? "<w:tblHeader/>" : ""}</w:trPr>${tc.join("")}</w:tr>`;
    });
    const side = (n: string, pt: number) => `<w:${n} w:w="${tw(pt)}" w:type="dxa"/>`;
    return `<w:tbl><w:tblPr><w:tblW w:w="${total}" w:type="dxa"/><w:jc w:val="center"/><w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"].map(line).join("")}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar>${side("top", CELL.y)}${side("left", CELL.x)}${side("bottom", CELL.y)}${side("right", CELL.x)}</w:tblCellMar></w:tblPr><w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join("")}</w:tblGrid>${tr.join("")}</w:tbl>`;
  }

  const images: Pic[] = [];
  function picture(pic: Pic, alt: string, w: number, h: number) {
    const size = `cx="${Math.round(w * 12700)}" cy="${Math.round(h * 12700)}"`;
    const n = images.push(pic);
    return `<w:p><w:pPr><w:pStyle w:val="fig"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent ${size}/><wp:docPr id="${n}" name="그림 ${n}" descr="${esc(alt)}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${n}" name="image${n}.${pic.ext}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="img${n}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext ${size}/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
  }

  const out = flowOf(paper, cover, (b) => pics.get(b)).map((f) =>
    f.t === "text" ? p(f.look, f.text)
    : f.t === "table" ? table(f)
    : f.t === "pic" ? picture(pics.get(f.block)!, f.alt, f.w, f.h)
    : `<w:p><w:pPr><w:pStyle w:val="gap"/><w:sectPr><w:type w:val="nextPage"/>${PAGE}</w:sectPr></w:pPr></w:p>`,
  );

  const field = (t: string) => `<w:r><w:fldChar w:fldCharType="${t}"/></w:r>`;
  const footer = `${XML}<w:ftr ${W}><w:p><w:pPr><w:pStyle w:val="Footer"/></w:pPr><w:r><w:t xml:space="preserve">- </w:t></w:r>${field("begin")}<w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r>${field("separate")}<w:r><w:t>1</w:t></w:r>${field("end")}<w:r><w:t xml:space="preserve"> -</w:t></w:r></w:p></w:ftr>`;
  const document = `${XML}<w:document ${W} ${R} xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>${out.join("")}<w:sectPr><w:footerReference w:type="default" r:id="footer"/>${PAGE}<w:pgNumType w:start="1"/></w:sectPr></w:body></w:document>`;

  const OFFICE = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const DOC = "application/vnd.openxmlformats-officedocument.wordprocessingml";
  const rels = (list: [string, string, string][]) => `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map(([id, type, target]) => `<Relationship Id="${id}" Type="${type}" Target="${target}"/>`).join("")}</Relationships>`;
  const now = new Date().toISOString().replace(/\.\d+/, "");
  const zip = new JSZip();
  const put = (path: string, data: string | Uint8Array, store = false) => zip.file(path, data, { createFolders: false, compression: store ? "STORE" : "DEFLATE" });
  put("[Content_Types].xml", `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="${DOC}.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${DOC}.styles+xml"/><Override PartName="/word/settings.xml" ContentType="${DOC}.settings+xml"/><Override PartName="/word/footer1.xml" ContentType="${DOC}.footer+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`);
  put("_rels/.rels", rels([["doc", `${OFFICE}/officeDocument`, "word/document.xml"], ["core", "http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties", "docProps/core.xml"]]));
  put("docProps/core.xml", `${XML}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(paper.title)}</dc:title><dc:creator>${esc(names(cover).join(", "))}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`);
  put("word/document.xml", document);
  put("word/styles.xml", stylesXml);
  put("word/settings.xml", `${XML}<w:settings ${W}><w:defaultTabStop w:val="800"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat><w:themeFontLang w:val="en-US" w:eastAsia="ko-KR"/></w:settings>`);
  put("word/footer1.xml", footer);
  put("word/_rels/document.xml.rels", rels([["styles", `${OFFICE}/styles`, "styles.xml"], ["settings", `${OFFICE}/settings`, "settings.xml"], ["footer", `${OFFICE}/footer`, "footer1.xml"], ...images.map((im, i): [string, string, string] => [`img${i + 1}`, `${OFFICE}/image`, `media/image${i + 1}.${im.ext}`])]));
  images.forEach((im, i) => put(`word/media/image${i + 1}.${im.ext}`, im.data, true));
  return zip.generateAsync({ type: "blob", compression: "DEFLATE", mimeType: `${DOC}.document` });
}

import { square } from "./blocks";

/** 복사한 것에 표가 있으면 칸들로. 엑셀·구글 시트·한글·워드·챗GPT 표 */
export function pastedRows(data: DataTransfer | null): string[][] | null {
  const plain = (data?.getData("text/plain") ?? "").replace(/\r\n?/g, "\n").replace(/\n+$/, "");
  if (plain.includes("\t")) return square(plain.split("\n").map((l) => l.split("\t").map((c) => c.trim())));
  const html = data?.getData("text/html") ?? "";
  if (!/<table/i.test(html)) return null;
  const table = new DOMParser().parseFromString(html, "text/html").querySelector("table");
  const rows = [...(table?.rows ?? [])].map((r) => [...r.cells].map((c) => (c.textContent ?? "").replace(/\s+/g, " ").trim()));
  return rows.length > 1 && rows.some((r) => r.length > 1) ? square(rows) : null;
}

// 독서 기록에서 짓는 글 (서버·화면 같이 씀). 규칙으로만 짓는다: 후속 탐구 질문, 생기부 문장
import { fitJosa } from "./josa";

export type BookRole = "" | "동기" | "근거";
export type Book = {
  id: number;
  title: string;
  author: string;
  quote: string;
  question: string;
  doc_id: number | null;
  doc_title: string;
  role: BookRole;
  read_on: string;
};

const trim = (s: string) => s.trim().replace(/[\s.?!。…"'“”‘’]+$/, "").replace(/^["'“‘]+/, "");

/** 생긴 질문을 해 볼 수 있는 후속 탐구 질문으로. 질문의 꼴(까닭·방법·정도·비교·관계·해결)마다 방법을 붙인다 */
export function followUp(question: string, docTitle = "", career = ""): string {
  const q = trim(question);
  if (!q) return "";
  const qq = `"${q}"${fitJosa(q, "을")}`;
  const frames: [RegExp, string][] = [
    [/해결|줄이|막|개선|바꾸려면|대책|방안/, `${qq} 풀 방법 두 가지를 세우고, 같은 조건에서 효과를 견주어 볼 수 있을까?`],
    [/영향|관계|따라|달라지|변하/, `${qq} 확인하려면 바꿀 것 하나와 잴 것 하나를 정해, 3번 이상 재고 그래프로 나타내 볼 수 있을까?`],
    [/얼마나|몇|정도|수치|양|속도|비율/, `${qq} 잴 기준과 단위를 정하고, 3번 이상 재어 평균으로 비교해 볼 수 있을까?`],
    [/다른|다르|차이|비교|같은가|같을까/, `${qq} 확인하려면 견줄 두 대상을 정하고, 같은 조건에서 차이를 표로 정리해 볼 수 있을까?`],
    [/왜|이유|까닭|원인/, `${qq} 밝히려면 원인으로 보이는 조건 하나만 바꿔 결과를 견주어 볼 수 있을까?`],
    [/어떻게|방법|과정/, `${qq} 작게 직접 해 보고, 단계마다 결과를 수치로 기록해 볼 수 있을까?`],
  ];
  const hit = frames.find(([re]) => re.test(q));
  let s = hit ? hit[1] : `${qq} 책 밖의 자료(논문, 통계, 기사)로 확인하고, 책의 주장과 견주어 볼 수 있을까?`;
  const c = career.split(",")[0]?.trim();
  if (c) s += ` ${c} 진로에서는 이 결과를 어디에 쓸 수 있을지도 함께 적어 보기.`;
  if (docTitle) s = `${docTitle} 다음 탐구: ${s}`;
  return s;
}

/** 생기부에 옮겨 쓸 독서활동 문장. "~함"으로 끝낸다 */
export function recordLine(b: Pick<Book, "title" | "author" | "quote" | "question" | "doc_title" | "role">, career = ""): string {
  const title = trim(b.title);
  if (!title) return "";
  const author = b.author.trim();
  const book = author ? `『${title}』(${author})` : `『${title}』`;
  const parts = [`${book}${fitJosa(author || title, "을 읽고")}`];
  const quote = trim(b.quote);
  const q = trim(b.question);
  if (quote) parts.push(` "${quote}"${fitJosa(quote, "이라는")} 문장에 주목함.`);
  else parts.push(" 책의 핵심 내용을 정리함.");
  if (q) parts.push(` 이를 통해 "${q}?"${fitJosa(q + "?", "이라는")} 질문을 품게 됨.`.replace("??", "?"));
  if (b.doc_title && b.role === "동기") parts.push(` 이 질문을 탐구 동기로 삼아 '${b.doc_title}' 탐구를 진행함.`);
  else if (b.doc_title) parts.push(` '${b.doc_title}' 탐구에서 책의 내용을 근거로 들어 주장을 뒷받침함.`);
  else if (q) parts.push(" 이 질문을 후속 탐구로 이어 가고자 함.");
  const c = career.split(",")[0]?.trim();
  if (c) parts.push(` ${c}${fitJosa(c, "과")} 연결하여 생각을 넓힘.`);
  return parts.join("");
}

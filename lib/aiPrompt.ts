import { z } from "zod";
import { standardOf, updatedLabel } from "./standards";

/** 내장 AI 지시문과 답 형식. 브라우저(내 키)와 서버(모둠 패스) 둘 다 이것을 쓴다. */
export const Output = z.object({
  suggestions: z.array(
    z.object({
      find: z.string(), // 바꿀 원래 글 (문서에 정확히 한 번)
      replace: z.string(), // 새 글
      reason: z.string(), // 이유
    }),
  ),
});

const SYSTEM = `당신은 고등학생 팀이 함께 쓰는 생기부(학교생활기록부) 프로젝트 문서를 돕는 AI입니다.
학생의 요청을 읽고, 문서를 고칠 수정 제안을 만드세요. 제안은 팀원이 읽고 수락해야 문서에 들어갑니다.

규칙:
- find 는 문서에 있는 글을 한 글자도 바꾸지 않고 그대로 옮긴 것이어야 하고, 문서에 딱 한 번만 나오는 부분이어야 합니다.
  짧은 단어가 여러 번 나오면 앞뒤를 더 붙여 길게 잡으세요.
- 문서 끝에 새 내용을 덧붙이려면 find 를 빈 문자열로 두세요.
- 학생이 쓴 글의 말투와 생각은 살리고, 필요한 부분만 작게 고치세요. 글 전체를 새로 쓰지 마세요.
- reason 에는 왜 고치면 좋은지 한두 문장으로 쓰세요.
- 제안은 많아야 5개. 고칠 것이 없으면 빈 목록을 돌려주세요.`;

/** 문서 종류마다 보는 것이 다르다 (lib/standards.ts) */
export const systemFor = (kind: string) => {
  const s = standardOf(kind);
  return `${SYSTEM}\n\n이 문서는 "${s.label}"입니다. ${s.ai} (${updatedLabel()} 기준)`;
};

export const MODEL = "claude-opus-5-5";

export const userMessage = (title: string, text: string, request: string) =>
  `<document title="${title}">\n${text}\n</document>\n\n요청: ${request}`;

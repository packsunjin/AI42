import { readFileSync } from "node:fs";
import { join } from "node:path";

let list: Record<string, { files?: string[] }> | null = null;

/**
 * 쓸 때 받는 코드(import())의 파일 주소. Next.js가 빌드할 때 적어 두는 목록에서 찾는다.
 * 이름은 "부르는 파일 -> import 한 것" (예: "components/DocEditor.tsx -> ./TableDialog"). 목록이 없으면 (개발 중) 빈 목록
 */
export function laterFiles(names: string[]): string[] {
  try {
    list ??= JSON.parse(readFileSync(join(process.cwd(), ".next/react-loadable-manifest.json"), "utf8"));
  } catch {
    list = {};
  }
  return [...new Set(names.flatMap((n) => list![n]?.files ?? []))].map((f) => `/_next/${f}`);
}

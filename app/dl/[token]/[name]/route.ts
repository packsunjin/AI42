import { takeFile } from "@/lib/handoff";

const TYPE: Record<string, string> = {
  pdf: "application/pdf",
  hwpx: "application/hwp+zip",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

/** 맡긴 파일 받기. 다른 브라우저에서 열 수 있게 로그인은 묻지 않는다 (주소를 짐작할 수 없고 10분 뒤에 사라진다) */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const f = await takeFile((await params).token);
  if (!f) return new Response("시간이 지나서 파일이 사라졌어요. 글자리에서 다시 받아 주세요.", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  return new Response(new Uint8Array(f.data), {
    headers: {
      "Content-Type": TYPE[f.name.split(".").pop()!.toLowerCase()] ?? "application/octet-stream",
      "Content-Length": String(f.data.length),
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(f.name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
    },
  });
}

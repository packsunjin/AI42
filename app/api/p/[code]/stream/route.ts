import { subscribe } from "@/lib/events";
import { codeContext } from "@/lib/showCode";

export const dynamic = "force-dynamic";

/** 이 발표를 넘기거나 고친 것만 알려 준다 */
export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const ctx = codeContext(req.headers, (await params).code);
  if ("error" in ctx) return ctx.error;
  const { doc } = ctx;
  const encoder = new TextEncoder();
  let stop = () => {};
  const stream = new ReadableStream({
    start(controller) {
      const write = (s: string) => {
        try {
          controller.enqueue(encoder.encode(s));
        } catch {
          stop();
        }
      };
      const off = subscribe(doc.team_id, (e) => {
        if ((e.type === "deck" || e.type === "show") && e.docId === doc.id) write(`data: ${JSON.stringify(e)}\n\n`);
      });
      const ping = setInterval(() => write(": ping\n\n"), 25_000);
      stop = () => {
        clearInterval(ping);
        off();
      };
      req.signal.addEventListener("abort", () => {
        stop();
        try {
          controller.close();
        } catch {}
      });
      write('data: {"type":"ready"}\n\n');
    },
    cancel: () => stop(),
  });
  return new Response(stream, { headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive" } });
}

import { teamContext } from "@/lib/api";
import { join, subscribe } from "@/lib/events";
import { isMember } from "@/lib/teams";

export const dynamic = "force-dynamic";

/** Server-Sent Events: pushes chat messages and "something changed" signals to team members. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await teamContext((await params).id);
  if ("error" in ctx) return ctx.error;

  const encoder = new TextEncoder();
  let cleanup = () => {};

  const stream = new ReadableStream({
    start(controller) {
      const send = (data: unknown) => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
        } catch {
          cleanup();
        }
      };
      const unsubscribe = subscribe(ctx.team.id, (e) => {
        send(e);
        if (e.type !== "members" || isMember(ctx.team.id, ctx.user.id)) return;
        cleanup(); // 모둠에서 나갔으면 더 보내지 않는다
        controller.close();
      });
      const doc = Number(new URL(req.url).searchParams.get("doc")) || null;
      let leave = () => {};
      // Comment line every 25s keeps proxies from closing an idle connection.
      const ping = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(": ping\n\n"));
        } catch {
          cleanup();
        }
      }, 25_000);
      cleanup = () => {
        clearInterval(ping);
        unsubscribe();
        leave();
        leave = () => {};
      };
      req.signal.addEventListener("abort", () => {
        cleanup();
        try {
          controller.close();
        } catch {}
      });
      send({ type: "ready" });
      leave = join(ctx.team.id, { userId: ctx.user.id, name: ctx.user.name, docId: doc });
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}

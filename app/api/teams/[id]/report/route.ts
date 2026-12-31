import { jsonError, teamContext } from "@/lib/api";
import { hasPass, usePass, PASS_REQUIRED } from "@/lib/plan";
import { COLUMNS, DEEDS, summarySentence, teamReport } from "@/lib/contrib";
import { PEER_ASKS, peerReport } from "@/lib/peer";
import { realRoleIn } from "@/lib/teams";

/** 기여도 표를 CSV로 내려준다. 엑셀에서 한글이 깨지지 않게 BOM을 붙인다. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await teamContext((await params).id);
  if ("error" in ctx) return ctx.error;
  if (!hasPass(ctx.team.id)) return jsonError(402, PASS_REQUIRED);
  usePass(ctx.team.id);

  const cell = (v: string | number) => {
    let s = String(v);
    if (/^[=+\-@]/.test(s)) s = "'" + s; // 엑셀이 수식으로 실행하지 않게
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  // 서로 평가는 선생님이 받을 때만 넣는다 (학생끼리는 서로의 평가를 볼 수 없다)
  const peer = realRoleIn(ctx.team.id, ctx.user.id) === "teacher" ? new Map(peerReport(ctx.team.id).lines.map((l) => [l.id, l])) : null;
  const one = (v: number | null) => (v === null ? "" : v.toFixed(1));
  const rows = [
    [...COLUMNS.map(([label]) => label), ...DEEDS.map((d) => d.name), "요약", "날짜별 활동", ...(peer ? [...PEER_ASKS.map(([s]) => `동료 평가: ${s}`), "자기 평가", "받은 평가"] : [])],
    ...teamReport(ctx.team.id).map((r) => {
      const p = peer?.get(r.id);
      return [
        ...COLUMNS.map(([, get]) => get(r)),
        ...DEEDS.map((d) => (d.n(r) ? [d.say(r), d.more(r)].filter(Boolean).join(": ") : "")),
        summarySentence(r),
        r.timeline.map((t) => `${t.day}: ${t.items.join(" / ")}`).join("\n"),
        ...(peer ? [...(p?.avg ?? [null, null, null]).map(one), p?.self ? p.self.join("/") + (p.selfNote ? ` "${p.selfNote}"` : "") : "", (p?.got ?? []).map((g) => `${g.from}: ${g.s.join("/")}${g.note ? ` "${g.note}"` : ""}`).join("\n")] : []),
      ];
    }),
  ];
  const csv = "\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
  const day = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" }); // YYYY-MM-DD
  const filename = `기여도_${ctx.team.name}_${day}.csv`;

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="report.csv"; filename*=UTF-8''${encodeURIComponent(filename)}`,
    },
  });
}

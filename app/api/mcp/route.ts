import { NextResponse } from "next/server";
import { userFromAuthHeader } from "@/lib/tokens";
import { getTeamFor, listMembers, listTeams } from "@/lib/teams";
import { recentMessages } from "@/lib/messages";
import { docText, getDoc, listComments, listDocs } from "@/lib/docs";
import { addComment, addSuggestion, listSuggestions, postMessage } from "@/lib/collab";
import { roleIn, TEACHER_READ_ONLY } from "@/lib/teams";
import type { User } from "@/lib/auth";

/*
 * MCP 서버 (Streamable HTTP, 상태 없음). 각자 자기 AI를 이 주소에 개인 토큰으로 연결한다.
 * AI는 문서를 직접 고칠 수 없고 suggest_edit 로 제안만 한다. 모든 행동은 "○○의 AI"로 기록된다.
 */

const SUPPORTED_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26"];

const INSTRUCTIONS =
  "고등학생 팀이 생기부(학교생활기록부) 프로젝트를 함께 하는 작업공간입니다. " +
  "당신은 이 토큰 주인의 AI이고, 하는 일은 모두 '그 학생의 AI'로 팀원들에게 표시됩니다. " +
  "문서는 직접 고칠 수 없습니다: suggest_edit 로 제안하면 사람이 읽고 수락하거나 거절합니다. " +
  "학생이 스스로 쓴 글을 대신 써 주기보다, 고칠 점을 짚고 근거와 함께 작게 제안하세요.";

type Args = Record<string, unknown>;
type Tool = {
  name: string;
  description: string;
  inputSchema: object;
  run: (user: User, a: Args) => unknown;
};

const str = (a: Args, k: string) => (typeof a[k] === "string" ? (a[k] as string) : "");
const num = (a: Args, k: string) => Number(a[k]);
const obj = (properties: object, required: string[]) => ({ type: "object", properties, required });
const S = (description: string) => ({ type: "string", description });
const N = (description: string) => ({ type: "integer", description });

/** 이 사용자가 볼 수 있는 문서인지 확인하고 돌려준다. write 면 선생님(읽기 전용)은 막는다. */
function docFor(user: User, id: number, write = false) {
  const doc = getDoc(id);
  const role = doc ? roleIn(doc.team_id, user.id) : null;
  if (!doc || !role) throw new Error("문서를 찾을 수 없어요.");
  if (write && role === "teacher") throw new Error(TEACHER_READ_ONLY);
  return doc;
}
function teamFor(user: User, id: number, write = false) {
  const team = getTeamFor(id, user.id);
  if (!team) throw new Error("모둠을 찾을 수 없어요.");
  if (write && roleIn(team.id, user.id) === "teacher") throw new Error(TEACHER_READ_ONLY);
  return team;
}
/** collab 함수는 실패하면 에러 문장(string)을 돌려준다 → 도구 에러로 바꾼다. */
function check<T>(res: T | string): T {
  if (typeof res === "string") throw new Error(res);
  return res;
}

const TOOLS: Tool[] = [
  {
    name: "list_teams",
    description: "내가 속한 팀 목록과 팀원.",
    inputSchema: obj({}, []),
    run: (user) =>
      listTeams(user.id).map((t) => ({
        team_id: t.id,
        name: t.name,
        description: t.description,
        members: listMembers(t.id).map((m) => (m.role === "teacher" ? `${m.name} (선생님)` : m.name)),
      })),
  },
  {
    name: "list_docs",
    description: "팀의 문서 목록.",
    inputSchema: obj({ team_id: N("팀 번호") }, ["team_id"]),
    run: (user, a) =>
      listDocs(teamFor(user, num(a, "team_id")).id).map((d) => ({
        doc_id: d.id,
        title: d.title,
        creator: d.creator_name,
        updated_at: d.updated_at,
      })),
  },
  {
    name: "read_doc",
    description: "문서 본문, 아직 해결 안 된 댓글, 대기 중인 수정 제안을 읽는다.",
    inputSchema: obj({ doc_id: N("문서 번호") }, ["doc_id"]),
    run: (user, a) => {
      const doc = docFor(user, num(a, "doc_id"));
      return {
        title: doc.title,
        text: docText(doc.id),
        open_comments: listComments(doc.id)
          .filter((c) => !c.resolved)
          .map((c) => ({ by: c.user_name + (c.via_ai ? "의 AI" : ""), quote: c.quote, body: c.body })),
        pending_suggestions: listSuggestions(doc.id)
          .filter((s) => s.status === "pending")
          .map((s) => ({ by: s.user_name + "의 AI", find: s.find, replace: s.replace, reason: s.reason })),
      };
    },
  },
  {
    name: "suggest_edit",
    description:
      "문서 수정을 제안한다 (바로 바뀌지 않고, 사람이 수락해야 반영됨). " +
      "find 는 문서에 정확히 한 번 나오는 원래 글이어야 한다. find 를 빈 문자열로 두면 replace 를 문서 끝에 덧붙인다.",
    inputSchema: obj(
      {
        doc_id: N("문서 번호"),
        find: S("바꿀 원래 글 (문서 그대로, 정확히 한 번 나오는 부분)"),
        replace: S("새 글"),
        reason: S("왜 이렇게 고치면 좋은지 한두 문장"),
      },
      ["doc_id", "find", "replace", "reason"],
    ),
    run: (user, a) => {
      const doc = docFor(user, num(a, "doc_id"), true);
      const res = check(addSuggestion(doc, user.id, str(a, "find"), str(a, "replace"), str(a, "reason"), { via: "MCP로 연결한 AI" }));
      return { suggestion_id: res.id, status: "팀원이 수락하면 문서에 반영돼요." };
    },
  },
  {
    name: "add_comment",
    description: "문서에 댓글을 단다. quote 에 문서 속 해당 부분을 넣으면 그 부분에 단 댓글로 보인다.",
    inputSchema: obj({ doc_id: N("문서 번호"), body: S("댓글"), quote: S("인용할 문서 속 글 (선택)") }, [
      "doc_id",
      "body",
    ]),
    run: (user, a) => {
      const doc = docFor(user, num(a, "doc_id"), true);
      return check(addComment(doc, user.id, str(a, "body"), str(a, "quote"), true));
    },
  },
  {
    name: "read_chat",
    description: "팀 채팅 최근 메시지.",
    inputSchema: obj({ team_id: N("팀 번호"), limit: N("가져올 개수 (기본 30, 최대 100)") }, ["team_id"]),
    run: (user, a) => {
      const team = teamFor(user, num(a, "team_id"));
      const limit = Math.min(Math.max(Number(a.limit) || 30, 1), 100);
      return recentMessages(team.id, limit).map((m) => ({
        by: m.user_name + (m.via_ai ? "의 AI" : ""),
        body: m.body,
        at: m.created_at,
      }));
    },
  },
  {
    name: "post_chat",
    description: "팀 채팅에 메시지를 보낸다 ('○○의 AI'로 표시됨).",
    inputSchema: obj({ team_id: N("팀 번호"), body: S("메시지") }, ["team_id", "body"]),
    run: (user, a) => {
      const team = teamFor(user, num(a, "team_id"), true);
      check(postMessage(team.id, user.id, str(a, "body"), true));
      return { ok: true };
    },
  },
];

type RpcRequest = { jsonrpc: "2.0"; id?: string | number | null; method: string; params?: Args };

const reply = (id: RpcRequest["id"], result: unknown) => NextResponse.json({ jsonrpc: "2.0", id, result });
const rpcError = (id: RpcRequest["id"], code: number, message: string, status = 200) =>
  NextResponse.json({ jsonrpc: "2.0", id: id ?? null, error: { code, message } }, { status });

export async function POST(req: Request) {
  const user = userFromAuthHeader(req.headers.get("authorization"));
  if (!user) return rpcError(null, -32001, "토큰이 없거나 틀렸어요. '내 AI 연결'에서 토큰을 만드세요.", 401);

  const msg = (await req.json().catch(() => null)) as RpcRequest | null;
  if (!msg || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") return rpcError(null, -32600, "Invalid Request", 400);

  // 알림(id 없음)에는 답하지 않는다
  if (msg.id === undefined) return new Response(null, { status: 202 });

  switch (msg.method) {
    case "initialize": {
      const asked = String(msg.params?.protocolVersion ?? "");
      return reply(msg.id, {
        protocolVersion: SUPPORTED_VERSIONS.includes(asked) ? asked : SUPPORTED_VERSIONS[0],
        capabilities: { tools: {} },
        serverInfo: { name: "ai42-workspace", version: "0.3.0" },
        instructions: INSTRUCTIONS,
      });
    }
    case "ping":
      return reply(msg.id, {});
    case "tools/list":
      return reply(msg.id, { tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) });
    case "tools/call": {
      const tool = TOOLS.find((t) => t.name === msg.params?.name);
      if (!tool) return rpcError(msg.id, -32602, `없는 도구: ${String(msg.params?.name)}`);
      try {
        const out = tool.run(user, (msg.params?.arguments as Args) ?? {});
        return reply(msg.id, { content: [{ type: "text", text: JSON.stringify(out, null, 2) }] });
      } catch (e) {
        return reply(msg.id, { content: [{ type: "text", text: (e as Error).message }], isError: true });
      }
    }
    default:
      return rpcError(msg.id, -32601, `Method not found: ${msg.method}`);
  }
}

/** 서버가 먼저 보내는 스트림은 없다 (스펙상 405 로 알린다). */
export function GET() {
  return new Response(null, { status: 405, headers: { Allow: "POST" } });
}

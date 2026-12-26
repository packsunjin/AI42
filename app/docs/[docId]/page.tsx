import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { currentUser, requireUser } from "@/lib/auth";
import { getTeamFor, listMembers, roleIn } from "@/lib/teams";
import { docState, docText, getDoc } from "@/lib/docs";
import HeadSky from "@/components/HeadSky";
import Menu from "@/components/Menu";
import { toB64 } from "@/lib/b64";
import { hasPass, serverAiEnabled } from "@/lib/plan";
import { isBlank } from "@/lib/request";
import { kindOf } from "@/lib/templates";
import { NO_DECK } from "@/lib/deckStore";
import DocEditor from "@/components/DocEditor";
import Prefetch from "@/components/Prefetch";
import { laterFiles } from "@/lib/laterFiles";
import ActionForm from "@/components/ActionForm";
import ConfirmSubmit from "@/components/ConfirmSubmit";
import { deleteDoc, renameDoc, setDue } from "@/app/actions";

// 문서 화면에서 쓸 때 받는 창 (components/Later.tsx). 화면이 다 뜨면 받아만 둔다
const LATER = ["DocEditor.tsx -> ./TableDialog", "DocEditor.tsx -> ./PhotoDialog", "DocEditor.tsx -> ./OtherAi", "GapPanel.tsx -> ./OneByOne", "KeywordMap.tsx -> ./SpaceView"].map((n) => `components/${n}`);

export const dynamic = "force-dynamic";

/** 탭과 인터넷이 끊겼을 때 문서 목록(components/OfflineDocs.tsx)에 문서 제목이 보이게 */
export async function generateMetadata({ params }: { params: Promise<{ docId: string }> }): Promise<Metadata> {
  const { docId } = await params;
  const user = await currentUser();
  const doc = user ? getDoc(Number(docId)) : null;
  return doc && roleIn(doc.team_id, user!.id) ? { title: `${doc.title} — 글자리` } : {};
}

export default async function DocPage({ params }: { params: Promise<{ docId: string }> }) {
  const { docId } = await params;
  const user = await requireUser(`/docs/${docId}`);
  const doc = getDoc(Number(docId));
  const role = doc ? roleIn(doc.team_id, user.id) : null;
  if (!doc || !role) notFound();
  const teacher = role === "teacher";
  const team = getTeamFor(doc.team_id, user.id)!;
  const text = docText(doc.id);

  return (
    <main className={isBlank(text) ? "doc-page doc-blank" : "doc-page"}>
      {/* 적는 칸이 위에 오게: 모둠 이름 한 줄, 제목·종류·단추·문서 관리가 한 줄 (globals.css "적는 칸을 위로") */}
      <Link href={`/teams/${doc.team_id}`} className="crumb">
        {team.name}
      </Link>
      <div className="page-head doc-head">
        <div>
          <h1>{doc.title}</h1>
          <p>{kindOf(doc.kind).label}</p>
        </div>
        <HeadSky text={text} />
        {!teacher && <Prefetch files={laterFiles(LATER)} />}
        <div className="row">
          <Link href={`/docs/${doc.id}/paper`} className="btn btn-primary">
            완성본
          </Link>
          {!NO_DECK.includes(doc.kind) && (
            <Link href={`/docs/${doc.id}/slides`} className="btn">
              발표
            </Link>
          )}
          <Link href={`/docs/${doc.id}/practice`} className="btn">
            질문 연습
          </Link>
          {/* 기록은 볼 때만 들르는 곳이라 글자 단추로 (완성본 > 발표·질문 연습 > 기록) */}
          <Link href={`/docs/${doc.id}/history`} className="doc-link">
            버전 기록
          </Link>
          <Link href={`/docs/${doc.id}/ai-log`} className="doc-link">
            AI 활용 내역
          </Link>
        </div>
        {!teacher && (
          <Menu className="doc-manage" label="문서 관리">
            <ActionForm action={renameDoc.bind(null, doc.id)} submit="이름 바꾸기" inline fields={[{ name: "title", label: "새 제목", required: true }]} />
            <ActionForm action={setDue.bind(null, doc.id)} submit="저장" inline fields={[{ name: "day", label: "내는 날", type: "date", value: doc.due ?? "" }]} />
            {(doc.creator_id === user.id || role === "owner") && (
              <form action={deleteDoc.bind(null, doc.id)}>
                <ConfirmSubmit label="문서 지우기" question="문서를 지울까요? 목록에서 사라지지만 쓴 사람의 기여 기록은 남아요." className="btn-sm btn-quiet" />
              </form>
            )}
          </Menu>
        )}
      </div>
      {teacher && <p className="banner">선생님 보기 화면이에요. 학생들이 고치는 내용이 바로 보여요. 글은 고칠 수 없고, 글을 드래그해 댓글로 피드백을 남길 수 있어요.</p>}
      <DocEditor
        docId={doc.id}
        teamId={doc.team_id}
        title={doc.title}
        created={doc.created_at}
        initialState={toB64(docState(doc.id))}
        text={text}
        meId={user.id}
        kind={doc.kind}
        serverAi={serverAiEnabled() && hasPass(doc.team_id)}
        career={user.career}
        readOnly={teacher}
        meName={user.name}
        blank={isBlank(text)}
        alone={listMembers(doc.team_id).filter((m) => m.role !== "teacher").length < 2}
        rubric={doc.rubric}
        due={doc.due}
      />
    </main>
  );
}

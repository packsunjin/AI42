import Link from "next/link";
import { ChevronLeft, Ellipsis, FileText, MessagesSquare, Presentation } from "lucide-react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { currentUser, requireUser } from "@/lib/auth";
import { getTeamFor, listMembers, roleIn } from "@/lib/teams";
import { docState, docText, getDoc } from "@/lib/docs";
import Menu from "@/components/Menu";
import { toB64 } from "@/lib/b64";
import { hasPass, serverAiEnabled } from "@/lib/plan";
import { isBlank } from "@/lib/docView";
import { kindOf } from "@/lib/templates";
import { NO_DECK } from "@/lib/deckStore";
import DocEditor from "@/components/DocEditor";
import { teamSchools } from "@/lib/school";
import OverlapNote from "@/components/OverlapNote";
import ChatDock from "@/components/ChatDock";
import { recentMessages } from "@/lib/messages";
import Prefetch from "@/components/Prefetch";
import { laterFiles } from "@/lib/laterFiles";
import ActionForm from "@/components/ActionForm";
import ConfirmSubmit from "@/components/ConfirmSubmit";
import { deleteDoc, renameDoc, setDue } from "@/app/actions";
import FeedbackTrack from "@/components/FeedbackTrack";
import { feedbackList } from "@/lib/feedbackTrack";
import FollowUp from "@/components/FollowUp";
import { prevOf } from "@/lib/followUp";
import SubmitBadge from "@/components/SubmitBadge";
import SubmitButton from "@/components/SubmitButton";
import { submissionSummary } from "@/lib/submission";

// 문서 화면에서 쓸 때 받는 창 (components/Later.tsx). 화면이 다 뜨면 받아만 둔다
/** 받은 양식의 칸마다 안내 (lib/formFit.ts). 없거나 깨졌으면 빈 것 */
const guideOf = (s: string): Record<string, string> => {
  try {
    return s ? JSON.parse(s) : {};
  } catch {
    return {};
  }
};

const LATER = ["DocEditor.tsx -> ./TableDialog", "DocEditor.tsx -> ./PhotoDialog", "DocEditor.tsx -> ./OtherAi", "GapPanel.tsx -> ./OneByOne", "KeywordMap.tsx -> ./SpaceView", "DocEditor.tsx -> ./KeywordMap", "KeywordMap.tsx -> ./Galaxy", "DocEditor.tsx -> ./OriginNote", "SectionClaim.tsx -> ./History", "DocEditor.tsx -> ./AiPanel", "DocEditor.tsx -> ./Rubric", "DocEditor.tsx -> ./Spell", "DocEditor.tsx -> ./SourceCheck", "DocEditor.tsx -> ./LabLog"].map((n) => `components/${n}`);

export const dynamic = "force-dynamic";

/** 탭과 인터넷이 끊겼을 때 문서 목록(components/OfflineDocs.tsx)에 문서 제목이 보이게 */
export async function generateMetadata({ params }: { params: Promise<{ docId: string }> }): Promise<Metadata> {
  const { docId } = await params;
  const user = await currentUser();
  const doc = user ? getDoc(Number(docId)) : null;
  return doc && roleIn(doc.team_id, user!.id) ? { title: `${doc.title} | 글자리` } : {};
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
  const members = listMembers(doc.team_id);
  const prev = prevOf(doc.id);
  const sub = submissionSummary(doc.id, text); // 제출본 (lib/submission.ts)

  // 위 줄에는 아이콘만 (이름은 올리면 뜨고, 읽어 주기에는 그대로). ⋯ 안에는 글로
  const VIEWS: [string, string, React.ReactNode][] = [
    ["paper", "완성본", <FileText key="p" size={19} aria-hidden />],
    ...(NO_DECK.includes(doc.kind) ? [] : [["slides", "발표", <Presentation key="s" size={19} aria-hidden />] as [string, string, React.ReactNode]]),
    ["practice", "질문 연습", <MessagesSquare key="q" size={19} aria-hidden />],
  ];
  const views = (icons: boolean) =>
    VIEWS.map(([path, name, icon]) =>
      icons ? (
        <Link key={path} href={`/docs/${doc.id}/${path}`} aria-label={name} data-tip={name}>
          {icon}
          <span className="sr-only">{name}</span>
        </Link>
      ) : (
        <Link key={path} href={`/docs/${doc.id}/${path}`}>{name}</Link>
      ),
    );

  return (
    <main data-full className={isBlank(text) ? "doc-page doc-blank" : "doc-page"}>
      {/* 위 줄은 DocEditor 가 그린다 (저장 표시와 보는 사람이 그 안에 있어서). 여기서는 왼쪽과 오른쪽 조각만 */}
      <DocEditor
        head={
          <>
            <Link href={`/teams/${doc.team_id}`} className="ui-back" aria-label={team.name} data-tip={team.name}>
              <ChevronLeft size={22} aria-hidden />
            </Link>
            <h1 className="ui-appbar-title" title={`${team.name}, ${kindOf(doc.kind).label}`} tabIndex={teacher ? undefined : 0} aria-describedby={teacher ? undefined : "doc-title-how"}>{doc.title}</h1>
            {!teacher && <span id="doc-title-how" hidden>Enter나 F2로 이름 바꾸기</span>}
            {teacher && <span className="ui-pill only-wide">보기 전용</span>}
            {!teacher && <OverlapNote docId={doc.id} title={doc.title} />}
            <FeedbackTrack docId={doc.id} teamId={doc.team_id} readOnly={teacher} initial={feedbackList(doc.id)} />
            <SubmitBadge docId={doc.id} initial={sub} />
          </>
        }
        actions={
          <>
            <nav className="doc-views" aria-label="이 문서의 다른 화면">{views(true)}</nav>
            {/* 볼 때만 들르는 기록과 문서 관리는 ⋯ 안에. 폰에서는 다른 화면도 여기 */}
            <Menu className="doc-manage" label={teacher ? "기록" : "문서 관리"} icon={<Ellipsis size={20} aria-hidden />}>
              <nav className="menu-views" aria-label="다른 화면">{views(false)}</nav>
              <Link href={`/docs/${doc.id}/history`} className="menu-link">
                버전 기록
              </Link>
              <Link href={`/docs/${doc.id}/ai-log`} className="menu-link">
                AI 활용 내역
              </Link>
              <Link href={`/docs/${doc.id}/origin`} className="menu-link">
                근거
              </Link>
              <Link href={`/docs/${doc.id}/polish`} className="menu-link">
                문장 다듬기
              </Link>
              {!teacher && (
                <Link href={`/docs/${doc.id}/roles`} className="menu-link">
                  역할 나누기
                </Link>
              )}
              {prev && (
                <Link href={`/docs/${prev.id}`} className="menu-link" title={prev.title}>
                  앞선 탐구 보기
                </Link>
              )}
              {sub && (
                <Link href={`/docs/${doc.id}/submitted`} className="menu-link">
                  제출본
                </Link>
              )}
              {!teacher && <SubmitButton docId={doc.id} done={!!sub} menu />}
              {!teacher && <FollowUp docId={doc.id} mode="menu" />}
              {!teacher && (
                <>
                  <hr />
                  <ActionForm action={renameDoc.bind(null, doc.id)} submit="이름 바꾸기" inline fields={[{ name: "title", label: "새 제목", required: true, value: doc.title }]} />
                  <ActionForm action={setDue.bind(null, doc.id)} submit="저장" inline fields={[{ name: "day", label: "내는 날", type: "date", value: doc.due ?? "" }]} />
                  {(doc.creator_id === user.id || role === "owner") && (
                    <form action={deleteDoc.bind(null, doc.id)}>
                      <ConfirmSubmit label="보고서 지우기" question="보고서를 지울까요? 쓴 사람의 기여 기록은 남아요." className="btn-sm btn-quiet" />
                    </form>
                  )}
                </>
              )}
            </Menu>
          </>
        }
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
        crew={members.map((m) => m.name)}
        teachers={members.filter((m) => m.role === "teacher").map((m) => m.name)}
        schools={teamSchools(doc.team_id)}
        blank={isBlank(text)}
        alone={members.filter((m) => m.role !== "teacher").length < 2}
        rubric={doc.rubric}
        guide={guideOf(doc.guide)}
        due={doc.due}
      />
      {!teacher && <Prefetch files={laterFiles(LATER)} />}
      {/* 쓰다가 나가지 않고 채팅 (카톡처럼 오른쪽 아래) */}
      <ChatDock teamId={doc.team_id} docId={doc.id} meId={user.id} initial={recentMessages(doc.team_id)} readOnly={teacher} names={members.filter((m) => m.id !== user.id).map((m) => m.name)} />
    </main>
  );
}

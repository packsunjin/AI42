import "next/link"; // 속도: 이 화면 묶음에 Link를 넣는다 (없으면 Next.js가 위쪽 화면의 JS를 같이 실어 보낸다)
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getTeamFor, roleIn } from "@/lib/teams";
import { listFiles } from "@/lib/files";
import { limitsFor } from "@/lib/plan";
import FilePanel from "@/components/FilePanel";

export const dynamic = "force-dynamic";

/* 자료 탭 */
export default async function FilesPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const team = getTeamFor(Number((await params).id), user.id);
  if (!team) notFound();
  const teacher = roleIn(team.id, user.id) === "teacher";
  return (
    <div id="files">
      <FilePanel teamId={team.id} meId={user.id} isOwner={team.owner_id === user.id} files={listFiles(team.id)} readOnly={teacher} maxMB={limitsFor(team.id).fileMB} />
    </div>
  );
}

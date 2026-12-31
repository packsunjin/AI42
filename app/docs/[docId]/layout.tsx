import TeamColors from "@/components/TeamColors";
import { getDoc } from "@/lib/docs";

export default async function DocLayout({ children, params }: { children: React.ReactNode; params: Promise<{ docId: string }> }) {
  return (
    <>
      <TeamColors teamId={getDoc(Number((await params).docId))?.team_id} />
      {children}
    </>
  );
}

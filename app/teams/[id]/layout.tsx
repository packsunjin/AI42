import TeamColors from "@/components/TeamColors";

export default async function TeamLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  return (
    <>
      <TeamColors teamId={Number((await params).id)} />
      {children}
    </>
  );
}

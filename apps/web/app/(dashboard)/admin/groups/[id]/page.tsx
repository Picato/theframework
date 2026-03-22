import { notFound } from "next/navigation";
import { Header } from "@/components/layout";
import { createClient } from "@/lib/supabase/server";
import { GroupDetail } from "@/components/admin/GroupDetail";

interface GroupDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function GroupDetailPage({ params }: GroupDetailPageProps): Promise<React.JSX.Element> {
  const { id } = await params;
  const supabase = await createClient();

  const [
    { data: group },
    { data: allUsers },
    { data: allKnowledges },
    { data: memberRows },
    { data: knowledgeRows },
  ] = await Promise.all([
    supabase.from("groups").select("id, name, description").eq("id", id).single(),
    supabase.from("users").select("id, email, name"),
    supabase.from("knowledges").select("id, name, description"),
    supabase.from("user_groups").select("user_id").eq("group_id", id),
    supabase.from("knowledge_groups").select("knowledge_id").eq("group_id", id),
  ]);

  if (!group) notFound();

  const memberIds = (memberRows ?? []).map((r) => r.user_id);
  const knowledgeIds = (knowledgeRows ?? []).map((r) => r.knowledge_id);

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <Header
        title={group.name}
        description={group.description ?? "Group members and knowledge access"}
      />
      <div className="flex-1 overflow-auto p-6">
        <GroupDetail
          groupId={id}
          allUsers={allUsers ?? []}
          allKnowledges={allKnowledges ?? []}
          memberIds={memberIds}
          knowledgeIds={knowledgeIds}
        />
      </div>
    </div>
  );
}

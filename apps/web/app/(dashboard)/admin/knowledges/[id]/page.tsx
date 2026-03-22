import { notFound } from "next/navigation";
import { Header } from "@/components/layout";
import { createClient } from "@/lib/supabase/server";
import { KnowledgeDetail } from "@/components/admin/KnowledgeDetail";

interface KnowledgeDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function KnowledgeDetailPage({ params }: KnowledgeDetailPageProps): Promise<React.JSX.Element> {
  const { id } = await params;
  const supabase = await createClient();

  const [
    { data: knowledge },
    { data: allGroups },
    { data: assignedGroupRows },
    { data: documents },
  ] = await Promise.all([
    supabase.from("knowledges").select("id, name, description").eq("id", id).single(),
    supabase.from("groups").select("id, name"),
    supabase.from("knowledge_groups").select("group_id").eq("knowledge_id", id),
    supabase
      .from("documents")
      .select("id, filename, status, content_type, created_at")
      .eq("id", id), // This returns empty — documents link via document_knowledges
  ]);

  if (!knowledge) notFound();

  const assignedGroupIds = (assignedGroupRows ?? []).map((r) => r.group_id);

  // Fetch documents linked to this knowledge via document_knowledges
  const { data: docKnowledges } = await supabase
    .from("document_knowledges")
    .select("document_id")
    .eq("knowledge_id", id);

  const docIds = (docKnowledges ?? []).map((r) => r.document_id);
  let linkedDocuments: { id: string; filename: string; status: string; created_at: string }[] = [];
  if (docIds.length > 0) {
    const { data: docs } = await supabase
      .from("documents")
      .select("id, filename, status, created_at")
      .in("id", docIds)
      .order("created_at", { ascending: false });
    linkedDocuments = docs ?? [];
  }

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <Header
        title={knowledge.name}
        description={knowledge.description ?? "Knowledge base groups and documents"}
      />
      <div className="flex-1 overflow-auto p-6">
        <KnowledgeDetail
          knowledgeId={id}
          allGroups={allGroups ?? []}
          assignedGroupIds={assignedGroupIds}
          documents={linkedDocuments}
        />
      </div>
    </div>
  );
}

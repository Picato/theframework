import { notFound } from "next/navigation";
import { Header } from "@/components/layout";
import { createClient } from "@/lib/supabase/server";
import { KnowledgeDocuments } from "./components/knowledge-documents";

interface KnowledgePageProps {
  params: Promise<{ id: string }>;
}

export default async function KnowledgeDetailPage({ params }: KnowledgePageProps): Promise<React.JSX.Element> {
  const { id } = await params;
  const supabase = await createClient();

  // Server-render only the knowledge metadata (name / description for the header).
  // All document state is managed client-side in KnowledgeDocuments.
  const { data: knowledge } = await supabase
    .from("knowledges")
    .select("id, name, description")
    .eq("id", id)
    .single<{ id: string; name: string; description: string | null }>();

  if (!knowledge) notFound();

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <Header
        title={knowledge.name}
        description={knowledge.description ?? "Upload and manage documents in this knowledge base"}
      />
      <div className="flex-1 overflow-auto p-6">
        <KnowledgeDocuments knowledgeId={id} />
      </div>
    </div>
  );
}

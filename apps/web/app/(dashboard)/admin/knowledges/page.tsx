import { Header } from "@/components/layout";
import { createClient } from "@/lib/supabase/server";
import { KnowledgesManager } from "@/components/admin/KnowledgesManager";

export default async function AdminKnowledgesPage(): Promise<React.JSX.Element> {
  const supabase = await createClient();

  const { data: knowledges } = await supabase
    .from("knowledges")
    .select("id, name, description, created_at")
    .order("created_at");

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <Header title="Knowledge Bases" description="Create and manage document collections" />
      <div className="flex-1 overflow-auto p-6">
        <KnowledgesManager knowledges={knowledges ?? []} />
      </div>
    </div>
  );
}

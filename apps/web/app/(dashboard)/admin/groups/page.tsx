import { Header } from "@/components/layout";
import { createClient } from "@/lib/supabase/server";
import { GroupsManager } from "@/components/admin/GroupsManager";

export default async function AdminGroupsPage(): Promise<React.JSX.Element> {
  const supabase = await createClient();

  const { data: groups } = await supabase
    .from("groups")
    .select("id, name, description, created_at")
    .order("created_at");

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <Header title="Groups" description="Create and manage access control groups" />
      <div className="flex-1 overflow-auto p-6">
        <GroupsManager groups={groups ?? []} />
      </div>
    </div>
  );
}

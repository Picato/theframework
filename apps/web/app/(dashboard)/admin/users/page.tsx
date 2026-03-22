import { Header } from "@/components/layout";
import { createClient } from "@/lib/supabase/server";
import { UserTable } from "@/components/admin/UserTable";

export default async function AdminUsersPage(): Promise<React.JSX.Element> {
  const supabase = await createClient();

  const [
    { data: users },
    { data: groups },
    { data: userGroups },
  ] = await Promise.all([
    supabase.from("users").select("id, email, name, role, created_at").order("created_at"),
    supabase.from("groups").select("id, name"),
    supabase.from("user_groups").select("user_id, group_id"),
  ]);

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <Header title="Users" description="Manage user roles and group memberships" />
      <div className="flex-1 overflow-auto p-6">
        <UserTable
          users={users ?? []}
          groups={groups ?? []}
          userGroups={userGroups ?? []}
        />
      </div>
    </div>
  );
}

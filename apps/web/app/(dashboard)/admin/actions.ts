"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

// ── Helper ────────────────────────────────────────────────────────────────────

async function assertAdmin(): Promise<void> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthenticated");

  const { data } = await supabase
    .from("users")
    .select("role")
    .eq("id", user.id)
    .single();

  if (data?.role !== "admin") throw new Error("Forbidden");
}

// ── Users ─────────────────────────────────────────────────────────────────────

export async function toggleUserRole(userId: string, newRole: "admin" | "member"): Promise<void> {
  await assertAdmin();
  const supabase = await createClient();
  const { error } = await supabase
    .from("users")
    .update({ role: newRole })
    .eq("id", userId);
  if (error) throw new Error(error.message);
  revalidatePath("/admin/users");
}

export async function assignUserToGroups(userId: string, groupIds: string[]): Promise<void> {
  await assertAdmin();
  const supabase = await createClient();

  // Remove all current group memberships for user
  const { error: delError } = await supabase
    .from("user_groups")
    .delete()
    .eq("user_id", userId);
  if (delError) throw new Error(delError.message);

  // Insert new memberships
  if (groupIds.length > 0) {
    const rows = groupIds.map((group_id) => ({ user_id: userId, group_id }));
    const { error: insError } = await supabase.from("user_groups").insert(rows);
    if (insError) throw new Error(insError.message);
  }

  revalidatePath("/admin/users");
}

// ── Groups ────────────────────────────────────────────────────────────────────

export async function createGroup(name: string, description: string): Promise<void> {
  await assertAdmin();
  const supabase = await createClient();
  const { error } = await supabase
    .from("groups")
    .insert({ name: name.trim(), description: description.trim() || null });
  if (error) throw new Error(error.message);
  revalidatePath("/admin/groups");
}

export async function updateGroup(id: string, name: string, description: string): Promise<void> {
  await assertAdmin();
  const supabase = await createClient();
  const { error } = await supabase
    .from("groups")
    .update({ name: name.trim(), description: description.trim() || null })
    .eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/admin/groups");
}

export async function deleteGroup(id: string): Promise<void> {
  await assertAdmin();
  const supabase = await createClient();
  const { error } = await supabase.from("groups").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/admin/groups");
}

export async function removeUserFromGroup(userId: string, groupId: string): Promise<void> {
  await assertAdmin();
  const supabase = await createClient();
  const { error } = await supabase
    .from("user_groups")
    .delete()
    .eq("user_id", userId)
    .eq("group_id", groupId);
  if (error) throw new Error(error.message);
  revalidatePath(`/admin/groups/${groupId}`);
}

export async function addUsersToGroup(groupId: string, userIds: string[]): Promise<void> {
  await assertAdmin();
  const supabase = await createClient();
  const rows = userIds.map((user_id) => ({ user_id, group_id: groupId }));
  const { error } = await supabase.from("user_groups").upsert(rows, { ignoreDuplicates: true });
  if (error) throw new Error(error.message);
  revalidatePath(`/admin/groups/${groupId}`);
}

export async function removeKnowledgeFromGroup(knowledgeId: string, groupId: string): Promise<void> {
  await assertAdmin();
  const supabase = await createClient();
  const { error } = await supabase
    .from("knowledge_groups")
    .delete()
    .eq("knowledge_id", knowledgeId)
    .eq("group_id", groupId);
  if (error) throw new Error(error.message);
  revalidatePath(`/admin/groups/${groupId}`);
}

export async function addKnowledgesToGroup(groupId: string, knowledgeIds: string[]): Promise<void> {
  await assertAdmin();
  const supabase = await createClient();
  const rows = knowledgeIds.map((knowledge_id) => ({ knowledge_id, group_id: groupId }));
  const { error } = await supabase.from("knowledge_groups").upsert(rows, { ignoreDuplicates: true });
  if (error) throw new Error(error.message);
  revalidatePath(`/admin/groups/${groupId}`);
}

// ── Knowledges ────────────────────────────────────────────────────────────────

export async function createKnowledge(name: string, description: string): Promise<void> {
  await assertAdmin();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { error } = await supabase
    .from("knowledges")
    .insert({ name: name.trim(), description: description.trim() || null, created_by: user!.id });
  if (error) throw new Error(error.message);
  revalidatePath("/admin/knowledges");
}

export async function updateKnowledge(id: string, name: string, description: string): Promise<void> {
  await assertAdmin();
  const supabase = await createClient();
  const { error } = await supabase
    .from("knowledges")
    .update({ name: name.trim(), description: description.trim() || null })
    .eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/admin/knowledges");
}

export async function deleteKnowledge(id: string): Promise<void> {
  await assertAdmin();
  const supabase = await createClient();
  const { error } = await supabase.from("knowledges").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/admin/knowledges");
}

export async function assignGroupsToKnowledge(knowledgeId: string, groupIds: string[]): Promise<void> {
  await assertAdmin();
  const supabase = await createClient();

  // Remove all current group assignments for this knowledge
  const { error: delError } = await supabase
    .from("knowledge_groups")
    .delete()
    .eq("knowledge_id", knowledgeId);
  if (delError) throw new Error(delError.message);

  // Insert new assignments
  if (groupIds.length > 0) {
    const rows = groupIds.map((group_id) => ({ knowledge_id: knowledgeId, group_id }));
    const { error: insError } = await supabase.from("knowledge_groups").insert(rows);
    if (insError) throw new Error(insError.message);
  }

  revalidatePath(`/admin/knowledges/${knowledgeId}`);
}

// ── Settings ──────────────────────────────────────────────────────────────────

export async function saveSetting(key: string, value: unknown): Promise<void> {
  await assertAdmin();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  const { error } = await supabase
    .from("settings")
    .upsert({ key, value, updated_at: new Date().toISOString(), updated_by: user!.id });
  if (error) throw new Error(error.message);

  revalidatePath("/admin/rag-config");
}

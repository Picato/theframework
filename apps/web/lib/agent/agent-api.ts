export interface AgentConversation {
  id: string;
  title: string | null;
  channel: string;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface AgentMessage {
  id: string;
  conversation_id: string;
  sender_type: "user" | "agent" | "tool";
  sender_id: string | null;
  content_type: "text" | "tool_call" | "tool_result";
  text_content: string | null;
  structured_data: Record<string, unknown>;
  created_at: string;
}

export interface AgentMemoryEntry {
  id: string;
  content: string;
  tags: string[];
  type: "daily" | "curated";
  date: string;
  created_at: string;
}

// ── Conversations ─────────────────────────────────────────────────────────────

export async function listConversations(): Promise<AgentConversation[]> {
  const res = await fetch("/api/agent/conversations");
  if (!res.ok) throw new Error("Failed to load conversations");
  const data = (await res.json()) as { conversations: AgentConversation[] };
  return data.conversations;
}

export async function getConversation(
  conversationId: string
): Promise<{ conversation: AgentConversation; messages: AgentMessage[] }> {
  const res = await fetch(`/api/agent/conversations?conversation_id=${conversationId}`);
  if (!res.ok) throw new Error("Failed to load conversation");
  return res.json() as Promise<{ conversation: AgentConversation; messages: AgentMessage[] }>;
}

export async function deleteConversation(conversationId: string): Promise<void> {
  const res = await fetch(`/api/agent/conversations?conversation_id=${conversationId}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error("Failed to delete conversation");
}

// ── Memory ────────────────────────────────────────────────────────────────────

export async function listMemory(
  limit = 20,
  offset = 0
): Promise<{ entries: AgentMemoryEntry[]; total: number }> {
  const res = await fetch(`/api/agent/memory?limit=${limit}&offset=${offset}`);
  if (!res.ok) throw new Error("Failed to load memory");
  return res.json() as Promise<{ entries: AgentMemoryEntry[]; total: number }>;
}

export async function deleteMemory(memoryId: string): Promise<void> {
  const res = await fetch(`/api/agent/memory?memory_id=${memoryId}`, { method: "DELETE" });
  if (!res.ok) throw new Error("Failed to delete memory entry");
}

// ── Profile ───────────────────────────────────────────────────────────────────

export async function getProfile(
  fileType: "PERSONA" | "INSTRUCTION" | "CONTEXT_GUIDE"
): Promise<{ file_type: string; content: string }> {
  const res = await fetch(`/api/agent/profile?file_type=${fileType}`);
  if (!res.ok) throw new Error("Failed to load profile");
  return res.json() as Promise<{ file_type: string; content: string }>;
}

export async function updateProfile(
  fileType: "PERSONA" | "INSTRUCTION" | "CONTEXT_GUIDE",
  content: string
): Promise<void> {
  const res = await fetch("/api/agent/profile", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ file_type: fileType, content }),
  });
  if (!res.ok) throw new Error("Failed to update profile");
}

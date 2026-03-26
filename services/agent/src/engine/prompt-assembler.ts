import { supabase } from "../lib/supabase.js";
import type { AgentSession } from "../types/agent.types.js";
import type { AgentMemoryEntry } from "../types/agent.types.js";
import { embedText } from "../lib/embedding.js";

interface UserContext {
  name: string | null;
  email: string;
  role: string;
}

/**
 * Assembles the full system prompt for an agent session.
 * Combines: PERSONA + INSTRUCTION + CONTEXT_GUIDE + user context + recent memory summary.
 */
export async function assembleSystemPrompt(
  session: AgentSession,
  userId: string,
  currentMessage: string
): Promise<string> {
  const [userContext, relevantMemory] = await Promise.all([
    loadUserContext(userId),
    loadRelevantMemory(session.agent.id, currentMessage),
  ]);

  const parts: string[] = [
    session.profiles.PERSONA,
    "\n---\n",
    session.profiles.INSTRUCTION,
    "\n---\n",
    session.profiles.CONTEXT_GUIDE,
    "\n---\n",
    formatUserContext(userContext),
  ];

  if (relevantMemory.length > 0) {
    parts.push("\n---\n", formatMemoryContext(relevantMemory));
  }

  parts.push("\n---\n", formatCurrentDate());

  return parts.join("\n");
}

async function loadUserContext(userId: string): Promise<UserContext> {
  const { data } = await supabase
    .from("users")
    .select("name, email, role")
    .eq("id", userId)
    .single();

  return data ?? { name: null, email: "", role: "member" };
}

async function loadRelevantMemory(
  agentId: string,
  currentMessage: string
): Promise<AgentMemoryEntry[]> {
  try {
    // Semantic search over agent memory
    const embedding = await embedText(currentMessage);

    const { data } = await supabase.rpc("match_agent_memory", {
      p_agent_id: agentId,
      query_embedding: embedding,
      match_threshold: 0.6,
      match_count: 5,
    });

    return (data ?? []) as AgentMemoryEntry[];
  } catch {
    // Memory load failure is non-fatal — continue without memory
    return [];
  }
}

function formatUserContext(user: UserContext): string {
  return [
    "## User Context",
    `- Name: ${user.name ?? "Unknown"}`,
    `- Email: ${user.email}`,
    `- Role: ${user.role}`,
  ].join("\n");
}

function formatMemoryContext(memories: AgentMemoryEntry[]): string {
  const lines = ["## Relevant Memory from Previous Conversations", ""];
  for (const m of memories) {
    const tags = m.tags?.length ? ` [${m.tags.join(", ")}]` : "";
    lines.push(`- ${m.content}${tags}`);
  }
  return lines.join("\n");
}

function formatCurrentDate(): string {
  return `## Current Date\n${new Date().toLocaleDateString("en-SG", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "Asia/Singapore",
  })}`;
}

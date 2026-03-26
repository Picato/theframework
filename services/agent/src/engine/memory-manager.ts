import { supabase } from "../lib/supabase.js";
import { embedText } from "../lib/embedding.js";
import type { AgentMemoryEntry } from "../types/agent.types.js";

export interface WriteMemoryInput {
  content: string;
  tags?: string[];
  type?: "daily" | "curated";
  entityRefs?: Record<string, unknown>;
}

export interface ReadMemoryInput {
  query: string;
  agentId: string;
  tags?: string[];
  daysBack?: number;
  limit?: number;
}

/**
 * Writes a memory entry with embedding for semantic retrieval.
 */
export async function writeMemory(
  agentId: string,
  input: WriteMemoryInput
): Promise<AgentMemoryEntry> {
  const { content, tags = [], type = "curated", entityRefs = {} } = input;

  let embedding: number[] | null = null;
  try {
    embedding = await embedText(content);
  } catch {
    // Store without embedding — memory write should not fail
  }

  const { data, error } = await supabase
    .from("agent_memory_entries")
    .insert({
      agent_id: agentId,
      content,
      tags,
      type,
      entity_refs: entityRefs,
      embedding,
      date: new Date().toISOString().split("T")[0],
    })
    .select()
    .single();

  if (error) throw new Error(`Failed to write memory: ${error.message}`);
  return data as AgentMemoryEntry;
}

/**
 * Reads relevant memories using semantic search + optional tag/date filters.
 */
export async function readMemory(input: ReadMemoryInput): Promise<AgentMemoryEntry[]> {
  const { query, agentId, tags, daysBack = 30, limit = 5 } = input;

  // Try semantic search first
  try {
    const embedding = await embedText(query);
    const { data: semanticResults } = await supabase.rpc("match_agent_memory", {
      p_agent_id: agentId,
      query_embedding: embedding,
      match_threshold: 0.55,
      match_count: limit,
    });

    if (semanticResults?.length > 0) {
      return semanticResults as AgentMemoryEntry[];
    }
  } catch {
    // Fall through to date-based fallback
  }

  // Fallback: recent memories by date + optional tag filter
  let query_ = supabase
    .from("agent_memory_entries")
    .select("*")
    .eq("agent_id", agentId)
    .gte("date", getDateDaysAgo(daysBack))
    .order("date", { ascending: false })
    .limit(limit);

  if (tags && tags.length > 0) {
    query_ = query_.overlaps("tags", tags);
  }

  const { data } = await query_;
  return (data ?? []) as AgentMemoryEntry[];
}

/**
 * List all memory entries for an agent (for the memory panel UI).
 */
export async function listMemory(
  agentId: string,
  options: { limit?: number; offset?: number } = {}
): Promise<{ entries: AgentMemoryEntry[]; total: number }> {
  const { limit = 20, offset = 0 } = options;

  const { data, error, count } = await supabase
    .from("agent_memory_entries")
    .select("*", { count: "exact" })
    .eq("agent_id", agentId)
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);

  if (error) throw new Error(`Failed to list memory: ${error.message}`);

  return {
    entries: (data ?? []) as AgentMemoryEntry[],
    total: count ?? 0,
  };
}

/**
 * Deletes a specific memory entry.
 */
export async function deleteMemoryEntry(entryId: string, agentId: string): Promise<void> {
  const { error } = await supabase
    .from("agent_memory_entries")
    .delete()
    .eq("id", entryId)
    .eq("agent_id", agentId);

  if (error) throw new Error(`Failed to delete memory: ${error.message}`);
}

function getDateDaysAgo(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return date.toISOString().split("T")[0];
}

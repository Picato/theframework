import { supabase } from "../lib/supabase.js";
import type { AgentSession, Agent, AgentProfiles } from "../types/agent.types.js";
import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));

const SESSION_TTL_MS = 30 * 60 * 1000; // 30 minutes

// In-memory session cache: userId → AgentSession
const cache = new Map<string, AgentSession>();

/**
 * Returns the agent session for a user, loading from DB/Storage if not cached.
 * Cache TTL is 30 minutes — on miss, a full cold-start load is performed.
 */
export async function getSession(userId: string): Promise<AgentSession> {
  const cached = cache.get(userId);
  if (cached && Date.now() - cached.lastAccessed < SESSION_TTL_MS) {
    cached.lastAccessed = Date.now();
    return cached;
  }

  const session = await loadSession(userId);
  cache.set(userId, session);
  return session;
}

/**
 * Invalidates the session cache for a user (e.g. after profile update).
 */
export function invalidateSession(userId: string): void {
  cache.delete(userId);
}

async function loadSession(userId: string): Promise<AgentSession> {
  // Load agent record — auto-provision if missing (existing users pre-dating migration 012)
  let { data: agent } = await supabase
    .from("agents")
    .select("*")
    .eq("user_id", userId)
    .eq("agent_type", "personal")
    .eq("status", "active")
    .single();

  if (!agent) {
    agent = await provisionAgentForUser(userId);
  }

  // Load profile files
  const profiles = await loadProfiles(agent as Agent);

  // Load assigned tool names
  const { data: agentTools } = await supabase
    .from("agent_tools")
    .select("tools(name)")
    .eq("agent_id", agent.id);

  const toolNames: string[] = (agentTools ?? [])
    .flatMap((at) => {
      const tool = (at as unknown as { tools: { name: string } | null }).tools;
      return tool ? [tool.name] : [];
    });

  // If no tools are assigned (e.g. seeded after agent was created), default to all 4
  const effectiveToolNames =
    toolNames.length > 0
      ? toolNames
      : ["search_knowledge", "web_search", "memory_read", "memory_write"];

  return {
    agent: agent as Agent,
    profiles,
    toolNames: effectiveToolNames,
    lastAccessed: Date.now(),
  };
}

async function loadProfiles(agent: Agent): Promise<AgentProfiles> {
  // Try loading from Supabase Storage
  const { data: profileFiles } = await supabase
    .from("agent_profile_files")
    .select("file_type, file_path")
    .eq("agent_id", agent.id);

  const profiles: Partial<AgentProfiles> = {};

  for (const fileType of ["PERSONA", "INSTRUCTION", "CONTEXT_GUIDE"] as const) {
    const record = (profileFiles ?? []).find((f) => f.file_type === fileType);

    if (record?.file_path) {
      const { data: fileData } = await supabase.storage
        .from("agent-profiles")
        .download(record.file_path);

      if (fileData) {
        profiles[fileType] = await fileData.text();
        continue;
      }
    }

    // Fallback: load default template from disk
    profiles[fileType] = loadDefaultProfile(fileType);
  }

  return profiles as AgentProfiles;
}

function loadDefaultProfile(fileType: "PERSONA" | "INSTRUCTION" | "CONTEXT_GUIDE"): string {
  const filePath = join(
    __dirname,
    "..",
    "..",
    "..",
    "profiles",
    "personal-agent",
    `${fileType}.md`
  );
  try {
    return readFileSync(filePath, "utf-8");
  } catch {
    return `# ${fileType}\n\nDefault ${fileType.toLowerCase()} profile.`;
  }
}

/**
 * Creates a personal agent for an existing user who was created before migration 012.
 * Mirrors the DB trigger logic from 012_agent_tables.sql.
 */
async function provisionAgentForUser(userId: string): Promise<Agent> {
  console.log(`[session-manager] Provisioning personal agent for existing user ${userId}`);

  // Create agent record
  const { data: newAgent, error: createError } = await supabase
    .from("agents")
    .insert({ user_id: userId, name: "Personal Agent", agent_type: "personal", status: "active" })
    .select()
    .single();

  if (createError || !newAgent) {
    throw new Error(`Failed to create personal agent: ${createError?.message}`);
  }

  // Assign all active tools
  const { data: tools } = await supabase
    .from("tools")
    .select("id")
    .eq("status", "active");

  if (tools && tools.length > 0) {
    await supabase.from("agent_tools").insert(
      tools.map((t) => ({ agent_id: newAgent.id, tool_id: t.id, config: {} }))
    );
  }

  // Upload default profiles to Storage
  await uploadDefaultProfiles(newAgent.id);

  return newAgent as Agent;
}

/**
 * Upload default profile files to Supabase Storage for a new agent.
 * Called during user/agent creation.
 */
export async function uploadDefaultProfiles(agentId: string): Promise<void> {
  for (const fileType of ["PERSONA", "INSTRUCTION", "CONTEXT_GUIDE"] as const) {
    const content = loadDefaultProfile(fileType);
    const filePath = `${agentId}/${fileType}.md`;
    const blob = new Blob([content], { type: "text/plain" });

    const { error: uploadError } = await supabase.storage
      .from("agent-profiles")
      .upload(filePath, blob, { upsert: true });

    if (uploadError) {
      console.error(`Failed to upload ${fileType} for agent ${agentId}:`, uploadError);
      continue;
    }

    // Upsert profile file record
    await supabase.from("agent_profile_files").upsert({
      agent_id: agentId,
      file_type: fileType,
      file_path: filePath,
      updated_at: new Date().toISOString(),
    }, { onConflict: "agent_id,file_type" });
  }
}

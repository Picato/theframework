export interface Agent {
  id: string;
  user_id: string;
  name: string;
  agent_type: "personal" | "specialist";
  status: "active" | "inactive";
  created_at: string;
}

export interface AgentProfileFile {
  id: string;
  agent_id: string;
  file_type: "PERSONA" | "INSTRUCTION" | "CONTEXT_GUIDE" | "MEMORY";
  file_path: string;
  content_hash: string | null;
  updated_at: string;
}

export interface AgentProfiles {
  PERSONA: string;
  INSTRUCTION: string;
  CONTEXT_GUIDE: string;
}

export interface AgentMemoryEntry {
  id: string;
  agent_id: string;
  date: string;
  type: "daily" | "curated";
  content: string;
  tags: string[];
  entity_refs: Record<string, unknown>;
  confidence: number;
  created_at: string;
}

export interface AgentSession {
  agent: Agent;
  profiles: AgentProfiles;
  toolNames: string[];
  lastAccessed: number; // timestamp for TTL
}

import type { ToolMap } from "../types/tool.types.js";
import { searchKnowledgeTool } from "./search-knowledge.js";
import { webSearchTool } from "./web-search.js";
import { createMemoryReadTool } from "./memory-read.js";
import { createMemoryWriteTool } from "./memory-write.js";

/**
 * Build a ToolMap for a specific agent.
 * Memory tools are bound to the agent ID via closures.
 * Only includes tools that the agent is assigned to use.
 */
export function buildToolMap(agentId: string, allowedToolNames: string[]): ToolMap {
  const allTools: ToolMap = {
    search_knowledge: searchKnowledgeTool,
    web_search: webSearchTool,
    memory_read: createMemoryReadTool(agentId),
    memory_write: createMemoryWriteTool(agentId),
  };

  // Filter to only the tools this agent is allowed to use
  const filtered: ToolMap = {};
  for (const name of allowedToolNames) {
    if (allTools[name]) {
      filtered[name] = allTools[name];
    }
  }

  return filtered;
}

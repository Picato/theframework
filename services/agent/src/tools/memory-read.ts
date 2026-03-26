import { z } from "zod";
import { tool } from "ai";
import { readMemory } from "../engine/memory-manager.js";

const schema = z.object({
  query: z.string().describe("What to look for in memory (semantic search)"),
  tags: z
    .array(z.string())
    .optional()
    .describe('Optional tags to filter memories (e.g., ["preference", "work"])'),
  days_back: z
    .number()
    .optional()
    .default(30)
    .describe("How many days back to search"),
  limit: z
    .number()
    .min(1)
    .max(10)
    .optional()
    .default(5)
    .describe("Maximum number of memories to return"),
});

// agentId is injected at tool-binding time via closure
export function createMemoryReadTool(agentId: string) {
  return tool({
    description:
      "Retrieve relevant memories about the user from previous conversations. Use this to recall user preferences, past decisions, and context.",
    parameters: schema,
    execute: async ({ query, tags, days_back = 30, limit = 5 }) => {
      try {
        const memories = await readMemory({
          query,
          agentId,
          tags,
          daysBack: days_back,
          limit,
        });

        if (memories.length === 0) {
          return { memories: [], message: "No relevant memories found." };
        }

        return {
          memories: memories.map((m) => ({
            content: m.content,
            tags: m.tags,
            type: m.type,
            date: m.date,
          })),
          message: `Found ${memories.length} relevant memory entry(ies).`,
        };
      } catch (err) {
        return {
          memories: [],
          error: err instanceof Error ? err.message : "Unknown error",
          message: "Failed to read memory.",
        };
      }
    },
  });
}

import { z } from "zod";
import { tool } from "ai";
import { writeMemory } from "../engine/memory-manager.js";

const schema = z.object({
  content: z.string().describe("The information to remember"),
  tags: z
    .array(z.string())
    .optional()
    .default([])
    .describe('Tags to categorize this memory (e.g., ["preference", "work", "personal"])'),
  type: z
    .enum(["daily", "curated"])
    .optional()
    .default("curated")
    .describe("Memory type: daily for routine observations, curated for important long-term info"),
});

// agentId is injected at tool-binding time via closure
export function createMemoryWriteTool(agentId: string) {
  return tool({
    description:
      "Save important information about the user to memory for future conversations. Use this for preferences, key decisions, important context.",
    parameters: schema,
    execute: async ({ content, tags = [], type = "curated" }) => {
      try {
        await writeMemory(agentId, { content, tags, type });
        return {
          success: true,
          message: `Memory saved successfully: "${content.slice(0, 80)}${content.length > 80 ? "..." : ""}"`,
        };
      } catch (err) {
        return {
          success: false,
          error: err instanceof Error ? err.message : "Unknown error",
          message: "Failed to save memory.",
        };
      }
    },
  });
}

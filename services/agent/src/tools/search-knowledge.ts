import { z } from "zod";
import { tool } from "ai";
import { supabase } from "../lib/supabase.js";
import { embedText } from "../lib/embedding.js";

const schema = z.object({
  query: z.string().describe("The search query to find relevant information"),
  knowledge_ids: z
    .array(z.string())
    .optional()
    .describe("Optional list of knowledge base IDs to search within"),
  max_results: z
    .number()
    .min(1)
    .max(10)
    .optional()
    .default(5)
    .describe("Maximum number of results to return"),
});

export const searchKnowledgeTool = tool({
  description:
    "Search the knowledge base for relevant information using semantic similarity. Returns matching document chunks with citations.",
  parameters: schema,
  execute: async ({ query, knowledge_ids, max_results = 5 }) => {
    try {
      const embedding = await embedText(query);

      // If no knowledge_ids provided, get all accessible knowledge base IDs
      let kbIds: string[] = knowledge_ids ?? [];
      if (kbIds.length === 0) {
        const { data: knowledges } = await supabase
          .from("knowledges")
          .select("id");
        kbIds = (knowledges ?? []).map((k) => k.id);
      }

      if (kbIds.length === 0) {
        return { results: [], message: "No knowledge bases available to search." };
      }

      const { data: chunks, error } = await supabase.rpc("match_chunks", {
        query_embedding: embedding,
        knowledge_ids: kbIds,
        match_threshold: 0.5,
        match_count: max_results,
      });

      if (error) throw new Error(`Search failed: ${error.message}`);

      interface ChunkRow {
        content: string;
        filename: string;
        document_id: string;
        similarity: number;
      }

      const results = (chunks ?? []).map((chunk: ChunkRow) => ({
        content: chunk.content,
        document_name: chunk.filename,
        document_id: chunk.document_id,
        similarity: Math.round(chunk.similarity * 100) / 100,
      }));

      if (results.length === 0) {
        return { results: [], message: "No relevant information found in the knowledge base." };
      }

      return {
        results,
        message: `Found ${results.length} relevant result(s) from the knowledge base.`,
      };
    } catch (err) {
      return {
        results: [],
        error: err instanceof Error ? err.message : "Unknown error",
        message: "Failed to search knowledge base.",
      };
    }
  },
});

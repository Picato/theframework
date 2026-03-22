import { GeminiEmbedding } from "./gemini.js";
import { OpenAIEmbedding } from "./openai.js";
import type { EmbeddingProvider } from "./types.js";
import type { EmbeddingSettings } from "../lib/settings.js";

export { GeminiEmbedding } from "./gemini.js";
export { OpenAIEmbedding } from "./openai.js";
export type { EmbeddingProvider } from "./types.js";

/**
 * Factory: instantiate the correct EmbeddingProvider based on settings.
 */
export function createEmbeddingProvider(settings: EmbeddingSettings): EmbeddingProvider {
  switch (settings.provider) {
    case "gemini":
      return new GeminiEmbedding(settings);
    case "openai":
      return new OpenAIEmbedding(settings);
    default:
      throw new Error(`Unknown embedding provider: ${(settings as EmbeddingSettings).provider}`);
  }
}

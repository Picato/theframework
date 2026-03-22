import { anthropic } from "@ai-sdk/anthropic";
import { createOpenAI } from "@ai-sdk/openai";
import type { LanguageModel } from "ai";

/**
 * Supported LLM providers.
 *
 * Set LLM_PROVIDER in .env.local:
 *   - "anthropic"        → Anthropic Claude (default)
 *   - "openai"           → OpenAI (GPT-4o, etc.)
 *   - "openai-compatible" → Any OpenAI-compatible endpoint
 *                           (Ollama, Azure OpenAI, Groq, LM Studio, Together AI, etc.)
 *                           Requires LLM_BASE_URL + LLM_API_KEY
 */
export type LLMProvider = "anthropic" | "openai" | "openai-compatible";

/**
 * Returns the configured LanguageModel for use with Vercel AI SDK.
 *
 * Usage:
 *   const model = getLLM();
 *   const result = await streamText({ model, messages });
 */
export function getLLM(): LanguageModel {
  const provider = (process.env.LLM_PROVIDER ?? "anthropic") as LLMProvider;

  switch (provider) {
    case "anthropic": {
      const model = process.env.LLM_MODEL ?? "claude-sonnet-4-6";
      return anthropic(model);
    }

    case "openai": {
      const openai = createOpenAI({
        apiKey: process.env.OPENAI_API_KEY,
      });
      const model = process.env.LLM_MODEL ?? "gpt-4o";
      return openai(model);
    }

    case "openai-compatible": {
      // Works with: Ollama, Azure OpenAI, Groq, LM Studio, Together AI,
      // Perplexity, Mistral, any provider that follows the OpenAI REST spec
      const baseURL = process.env.LLM_BASE_URL;
      if (!baseURL) {
        throw new Error(
          "LLM_BASE_URL is required when LLM_PROVIDER=openai-compatible"
        );
      }
      const openaiCompat = createOpenAI({
        baseURL,
        apiKey: process.env.LLM_API_KEY ?? "not-needed",
      });
      const model = process.env.LLM_MODEL ?? "gpt-4o";
      // Use .chat() to force /v1/chat/completions — third-party providers
      // (Kimi, Ollama, Groq, etc.) don't support the Responses API (/v1/responses)
      // that openaiCompat(model) defaults to in AI SDK v6
      return openaiCompat.chat(model);
    }

    default: {
      throw new Error(
        `Unknown LLM_PROVIDER: "${provider}". Valid values: anthropic | openai | openai-compatible`
      );
    }
  }
}

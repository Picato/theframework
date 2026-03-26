import { anthropic } from "@ai-sdk/anthropic";
import { openai } from "@ai-sdk/openai";
import { createOpenAI } from "@ai-sdk/openai";
import type { LanguageModel } from "ai";
import { config } from "../config.js";

/**
 * Returns a Vercel AI SDK LanguageModel based on LLM_PROVIDER env var.
 * Supports: anthropic, openai, openai-compatible (DeepSeek, Ollama, Groq, etc.)
 */
export function getLLM(): LanguageModel {
  const { provider, model, baseUrl, apiKey } = config.llm;

  switch (provider) {
    case "anthropic":
      return anthropic(model);

    case "openai":
      return openai(model);

    case "openai-compatible": {
      const customOpenAI = createOpenAI({ baseURL: baseUrl, apiKey });
      return customOpenAI(model);
    }

    default:
      return anthropic(model);
  }
}

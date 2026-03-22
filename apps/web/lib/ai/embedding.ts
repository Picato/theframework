import type { EmbeddingSettings } from "@/lib/settings";

export interface TextEmbeddingProvider {
  embedText(text: string): Promise<number[]>;
  readonly dimensions: number;
  readonly provider: string;
  readonly model: string;
}

// ── Gemini Embedding ──────────────────────────────────────────────────────────

class GeminiEmbedding implements TextEmbeddingProvider {
  readonly provider = "gemini";
  readonly dimensions: number;
  readonly model: string;

  constructor(model: string, dimensions: number) {
    this.model = model;
    this.dimensions = dimensions;
  }

  async embedText(text: string): Promise<number[]> {
    const apiKey = process.env.GOOGLE_AI_API_KEY;
    if (!apiKey) throw new Error("GOOGLE_AI_API_KEY is not set");

    // Use REST API directly — the JS SDK doesn't expose outputDimensionality
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${this.model}:embedContent?key=${apiKey}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: `models/${this.model}`,
        content: { parts: [{ text }] },
        taskType: "RETRIEVAL_QUERY",
        outputDimensionality: this.dimensions,
      }),
    });

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Gemini embedding failed (${res.status}): ${err}`);
    }

    const data = (await res.json()) as { embedding: { values: number[] } };
    return data.embedding.values;
  }
}

// ── OpenAI Embedding ──────────────────────────────────────────────────────────

class OpenAIEmbedding implements TextEmbeddingProvider {
  readonly provider = "openai";
  readonly dimensions: number;
  readonly model: string;

  constructor(model: string, dimensions: number) {
    this.model = model;
    this.dimensions = dimensions;
  }

  async embedText(text: string): Promise<number[]> {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) throw new Error("OPENAI_API_KEY is not set");

    const { OpenAI } = await import("openai");
    const openai = new OpenAI({ apiKey });

    const response = await openai.embeddings.create({
      model: this.model,
      input: text,
      dimensions: this.dimensions,
    });

    return response.data[0].embedding;
  }
}

// ── Factory ───────────────────────────────────────────────────────────────────

export function createEmbeddingProvider(settings: EmbeddingSettings): TextEmbeddingProvider {
  switch (settings.provider) {
    case "gemini":
      return new GeminiEmbedding(settings.model, settings.dimensions);
    case "openai":
      return new OpenAIEmbedding(settings.model, settings.dimensions);
    default:
      throw new Error(`Unknown embedding provider: "${settings.provider}"`);
  }
}

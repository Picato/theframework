import { config } from "../config.js";

/**
 * Generates a 1536-dim text embedding using Gemini Embedding 2 (Matryoshka).
 * Same model as the processor service — vectors are compatible with pgvector.
 */
export async function embedText(text: string): Promise<number[]> {
  const apiKey = config.google.apiKey;
  const model = "gemini-embedding-exp-03-07";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:embedContent?key=${apiKey}`;

  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: `models/${model}`,
      content: { parts: [{ text }] },
      outputDimensionality: 1536,
    }),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Gemini embedding failed: ${response.status} ${err}`);
  }

  const result = (await response.json()) as { embedding: { values: number[] } };
  return result.embedding.values;
}

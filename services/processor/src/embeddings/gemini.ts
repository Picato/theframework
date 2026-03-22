import { GoogleGenerativeAI, TaskType } from "@google/generative-ai";
import type { EmbeddingProvider } from "./types.js";
import type { EmbeddingSettings } from "../lib/settings.js";

export class GeminiEmbedding implements EmbeddingProvider {
  readonly provider = "gemini";
  private readonly genAI: GoogleGenerativeAI;
  private readonly modelName: string;
  private readonly dimensions: number;

  constructor(settings: EmbeddingSettings) {
    const apiKey = settings.apiKey ?? process.env.GOOGLE_AI_API_KEY;
    if (!apiKey) throw new Error("GOOGLE_AI_API_KEY is required for Gemini embedding");

    this.genAI = new GoogleGenerativeAI(apiKey);
    this.modelName = settings.model;
    this.dimensions = settings.dimensions;
  }

  async embedText(text: string): Promise<number[]> {
    const model = this.genAI.getGenerativeModel({ model: this.modelName });
    const result = await model.embedContent({
      content: { parts: [{ text }], role: "user" },
      taskType: TaskType.RETRIEVAL_DOCUMENT,
      // Matryoshka truncation — request exactly the configured dimensions
      outputDimensionality: this.dimensions,
    } as Parameters<typeof model.embedContent>[0]);

    return this.truncate(result.embedding.values);
  }

  async embedImage(imageBuffer: Buffer, mimeType: string): Promise<number[]> {
    const model = this.genAI.getGenerativeModel({ model: this.modelName });
    const imageBase64 = imageBuffer.toString("base64");

    const result = await model.embedContent({
      content: {
        parts: [{ inlineData: { mimeType, data: imageBase64 } }],
        role: "user",
      },
      outputDimensionality: this.dimensions,
    } as Parameters<typeof model.embedContent>[0]);

    return this.truncate(result.embedding.values);
  }

  getDimensions(): number {
    return this.dimensions;
  }

  /** Truncate to configured dimensions (Matryoshka property) */
  private truncate(values: number[]): number[] {
    if (values.length <= this.dimensions) return values;
    return values.slice(0, this.dimensions);
  }
}

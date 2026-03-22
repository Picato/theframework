import OpenAI from "openai";
import type { EmbeddingProvider } from "./types.js";
import type { EmbeddingSettings } from "../lib/settings.js";

export class OpenAIEmbedding implements EmbeddingProvider {
  readonly provider = "openai";
  private readonly client: OpenAI;
  private readonly modelName: string;
  private readonly dimensions: number;

  constructor(settings: EmbeddingSettings) {
    const apiKey = settings.apiKey ?? process.env.OPENAI_API_KEY;
    if (!apiKey) throw new Error("OPENAI_API_KEY is required for OpenAI embedding");

    this.client = new OpenAI({ apiKey });
    this.modelName = settings.model;
    this.dimensions = settings.dimensions;
  }

  async embedText(text: string): Promise<number[]> {
    const response = await this.client.embeddings.create({
      model: this.modelName,
      input: text,
      dimensions: this.dimensions,
    });
    return response.data[0].embedding;
  }

  async embedImage(_imageBuffer: Buffer, _mimeType: string): Promise<number[]> {
    throw new Error("OpenAI does not support image embedding");
  }

  getDimensions(): number {
    return this.dimensions;
  }
}

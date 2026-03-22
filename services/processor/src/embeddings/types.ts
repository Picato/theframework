/**
 * Embedding provider abstraction.
 * Swap Gemini / OpenAI / BGE without touching business logic.
 */
export interface EmbeddingProvider {
  /** Generate embedding vector for a text string */
  embedText(text: string): Promise<number[]>;
  /** Generate embedding vector for an image buffer */
  embedImage(imageBuffer: Buffer, mimeType: string): Promise<number[]>;
  /** Output vector dimensions — must match pgvector column size */
  getDimensions(): number;
  /** Provider name for logging / Langfuse metadata */
  readonly provider: string;
}

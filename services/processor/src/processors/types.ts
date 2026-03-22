export interface Chunk {
  content: string;
  chunkIndex: number;
  metadata: Record<string, unknown>;
}

export interface FileProcessor {
  /** Extract raw text from file bytes */
  parse(content: Buffer): Promise<string>;
}

/** Split text into overlapping chunks */
export function chunkText(
  text: string,
  chunkSize = 512,
  chunkOverlap = 64
): Chunk[] {
  const words = text.split(/\s+/).filter(Boolean);
  const chunks: Chunk[] = [];
  let i = 0;
  let idx = 0;

  while (i < words.length) {
    const chunkWords = words.slice(i, i + chunkSize);
    chunks.push({
      content: chunkWords.join(" "),
      chunkIndex: idx,
      metadata: { wordStart: i, wordEnd: i + chunkWords.length },
    });
    i += chunkSize - chunkOverlap;
    idx++;
  }

  return chunks;
}

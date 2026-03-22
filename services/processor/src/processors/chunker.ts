import { countTokens } from "./tokenizer.js";
import type { Segment } from "./parser.js";
import type { ChunkingStrategyConfig } from "../lib/settings.js";

// ── Types ─────────────────────────────────────────────────────────────────────

export interface Chunk {
  content: string;
  chunkIndex: number;
  metadata: {
    type: "text";
    page_number?: number;
    heading?: string;
    source_filename?: string;
    chunk_index: number;
  };
}

// ── Entry point ───────────────────────────────────────────────────────────────

/**
 * Convert parsed document segments into fixed-size overlapping chunks
 * according to the configured strategy.
 */
export function chunkContent(
  segments: Segment[],
  config: ChunkingStrategyConfig,
  sourceFilename?: string
): Chunk[] {
  switch (config.strategy) {
    case "page_split":
      return chunkByPage(segments, config, sourceFilename);
    case "heading_sections":
      return chunkBySection(segments, config, sourceFilename);
    case "paragraph_merge":
      return chunkByParagraphMerge(segments, config, sourceFilename);
    case "fixed_size":
    default:
      return chunkFixedSize(
        segments.map((s) => s.text).join("\n\n"),
        config,
        sourceFilename
      );
  }
}

// ── Strategies ────────────────────────────────────────────────────────────────

/** page_split: one chunk per page; split the page if it exceeds chunk_size */
function chunkByPage(
  segments: Segment[],
  config: ChunkingStrategyConfig,
  sourceFilename?: string
): Chunk[] {
  const chunks: Chunk[] = [];

  for (const seg of segments) {
    const pageChunks = splitToTokenChunks(seg.text, config.chunk_size, config.overlap);
    for (const text of pageChunks) {
      chunks.push(makeChunk(text, chunks.length, sourceFilename, {
        page_number: seg.pageNumber,
      }));
    }
  }

  return chunks;
}

/** heading_sections: one chunk per section (grouped by heading); split large sections */
function chunkBySection(
  segments: Segment[],
  config: ChunkingStrategyConfig,
  sourceFilename?: string
): Chunk[] {
  // Group segments by heading
  const sections = new Map<string, string[]>();

  for (const seg of segments) {
    const key = seg.heading ?? "__no_heading__";
    const existing = sections.get(key) ?? [];
    existing.push(seg.text);
    sections.set(key, existing);
  }

  const chunks: Chunk[] = [];

  for (const [heading, texts] of sections) {
    const sectionText = texts.join("\n\n");
    const subChunks = splitToTokenChunks(sectionText, config.chunk_size, config.overlap);
    for (const text of subChunks) {
      chunks.push(makeChunk(text, chunks.length, sourceFilename, {
        heading: heading === "__no_heading__" ? undefined : heading,
      }));
    }
  }

  return chunks;
}

/** paragraph_merge: accumulate paragraphs until chunk_size; flush when full */
function chunkByParagraphMerge(
  segments: Segment[],
  config: ChunkingStrategyConfig,
  sourceFilename?: string
): Chunk[] {
  const chunks: Chunk[] = [];
  let buffer = "";
  let bufferTokens = 0;

  const flush = (): void => {
    if (buffer.trim().length === 0) return;
    chunks.push(makeChunk(buffer.trim(), chunks.length, sourceFilename, {}));
    buffer = "";
    bufferTokens = 0;
  };

  for (const seg of segments) {
    const tokens = countTokens(seg.text);

    if (tokens > config.chunk_size) {
      // Paragraph itself exceeds limit — flush buffer then split the paragraph
      flush();
      const subChunks = splitToTokenChunks(seg.text, config.chunk_size, config.overlap);
      for (const text of subChunks) {
        chunks.push(makeChunk(text, chunks.length, sourceFilename, {
          heading: seg.heading,
        }));
      }
      continue;
    }

    if (bufferTokens + tokens > config.chunk_size) {
      flush();
    }

    buffer += (buffer ? "\n\n" : "") + seg.text;
    bufferTokens += tokens;
  }

  flush();
  return chunks;
}

/** fixed_size: sliding window over the full concatenated text */
function chunkFixedSize(
  fullText: string,
  config: ChunkingStrategyConfig,
  sourceFilename?: string
): Chunk[] {
  return splitToTokenChunks(fullText, config.chunk_size, config.overlap).map(
    (text, i) => makeChunk(text, i, sourceFilename, {})
  );
}

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Split text into overlapping token-window chunks.
 * Works at the word level — good enough for token approximation.
 */
function splitToTokenChunks(
  text: string,
  chunkSize: number,
  overlap: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const chunks: string[] = [];
  let start = 0;

  while (start < words.length) {
    // Build chunk up to chunkSize tokens
    let end = start;
    let tokens = 0;

    while (end < words.length) {
      const wordTokens = countTokens(words[end]);
      if (tokens + wordTokens > chunkSize && end > start) break;
      tokens += wordTokens;
      end++;
    }

    chunks.push(words.slice(start, end).join(" "));

    // Advance by (chunkSize - overlap) tokens
    let advance = 0;
    let advanceTokens = 0;
    const target = Math.max(1, chunkSize - overlap);

    while (start + advance < end && advanceTokens < target) {
      advanceTokens += countTokens(words[start + advance]);
      advance++;
    }

    start += advance;
    if (start >= end) break; // safety: no infinite loop
  }

  return chunks;
}

function makeChunk(
  content: string,
  index: number,
  sourceFilename: string | undefined,
  extra: { page_number?: number; heading?: string }
): Chunk {
  return {
    content,
    chunkIndex: index,
    metadata: {
      type: "text",
      chunk_index: index,
      source_filename: sourceFilename,
      ...extra,
    },
  };
}

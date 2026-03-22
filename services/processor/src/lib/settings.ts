import { supabase } from "./supabase.js";

// ── Types ─────────────────────────────────────────────────────────────────────

export interface EmbeddingSettings {
  provider: "gemini" | "openai";
  model: string;
  dimensions: number;
  apiKey?: string;
}

export interface ChunkingStrategyConfig {
  strategy: "page_split" | "paragraph_merge" | "heading_sections" | "fixed_size";
  chunk_size: number;
  overlap: number;
}

export interface ChunkingSettings {
  pdf: ChunkingStrategyConfig;
  docx: ChunkingStrategyConfig;
  txt: ChunkingStrategyConfig;
  html: ChunkingStrategyConfig;
  markdown: ChunkingStrategyConfig;
  default: ChunkingStrategyConfig;
}

// ── In-memory cache ───────────────────────────────────────────────────────────

interface CacheEntry {
  value: unknown;
  expiresAt: number;
}

const cache = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 60_000; // 60 seconds

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Read a settings value from the `settings` table.
 * Results are cached in memory for 60 seconds.
 */
export async function getSettings(key: "embedding"): Promise<EmbeddingSettings>;
export async function getSettings(key: "chunking"): Promise<ChunkingSettings>;
export async function getSettings(key: string): Promise<unknown>;
export async function getSettings(key: string): Promise<unknown> {
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const { data, error } = await supabase
    .from("settings")
    .select("value")
    .eq("key", key)
    .single();

  if (error || !data) {
    throw new Error(`Settings key "${key}" not found: ${error?.message ?? "no data"}`);
  }

  cache.set(key, { value: data.value, expiresAt: Date.now() + CACHE_TTL_MS });
  return data.value;
}

/** Invalidate a specific key (e.g. after an admin update) */
export function invalidateSettings(key: string): void {
  cache.delete(key);
}

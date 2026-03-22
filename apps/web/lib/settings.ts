import { createClient } from "@/lib/supabase/server";

export interface EmbeddingSettings {
  provider: string;
  model: string;
  dimensions: number;
}

export interface PromptTemplateSettings {
  system: string;
}

export interface ChunkingSettings {
  pdf: { strategy: string; chunk_size: number; overlap: number };
  docx: { strategy: string; chunk_size: number; overlap: number };
  txt: { strategy: string; chunk_size: number; overlap: number };
  html: { strategy: string; chunk_size: number; overlap: number };
  markdown: { strategy: string; chunk_size: number; overlap: number };
  default: { strategy: string; chunk_size: number; overlap: number };
}

export interface RetrievalSettings {
  match_threshold: number;
  match_count: number;
}

type SettingsValue = EmbeddingSettings | PromptTemplateSettings | ChunkingSettings | RetrievalSettings | Record<string, unknown>;

interface CacheEntry {
  value: SettingsValue;
  expiresAt: number;
}

const cache = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 60_000; // 60 seconds

export async function getSettings(key: "embedding"): Promise<EmbeddingSettings>;
export async function getSettings(key: "prompt_template"): Promise<PromptTemplateSettings>;
export async function getSettings(key: "chunking"): Promise<ChunkingSettings>;
export async function getSettings(key: "retrieval"): Promise<RetrievalSettings>;
export async function getSettings(key: string): Promise<SettingsValue>;
export async function getSettings(key: string): Promise<SettingsValue> {
  const now = Date.now();
  const cached = cache.get(key);

  if (cached && cached.expiresAt > now) {
    return cached.value;
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("settings")
    .select("value")
    .eq("key", key)
    .single();

  if (error || !data) {
    // Return sensible defaults if settings not found
    if (key === "embedding") {
      return {
        provider: "gemini",
        model: "gemini-embedding-2-preview",
        dimensions: 1536,
      } satisfies EmbeddingSettings;
    }
    if (key === "prompt_template") {
      return {
        system:
          "You are a helpful AI assistant. Answer questions based on the provided context. Cite sources using [1], [2], etc.",
      } satisfies PromptTemplateSettings;
    }
    if (key === "retrieval") {
      return { match_threshold: 0.4, match_count: 10 } satisfies RetrievalSettings;
    }
    throw new Error(`Settings key "${key}" not found: ${error?.message}`);
  }

  const value = data.value as SettingsValue;
  cache.set(key, { value, expiresAt: now + CACHE_TTL_MS });
  return value;
}

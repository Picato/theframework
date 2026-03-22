import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSettings } from "@/lib/settings";
import { createEmbeddingProvider } from "@/lib/ai/embedding";

interface RequestBody {
  query: string;
  knowledgeIds: string[];
  mode?: "vector" | "hybrid";
  threshold?: number;
  limit?: number;
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = (await request.json()) as RequestBody;
  const { query, knowledgeIds, mode = "hybrid", threshold = 0.3, limit = 10 } = body;

  if (!query?.trim()) return NextResponse.json({ error: "query required" }, { status: 400 });
  if (!knowledgeIds?.length) return NextResponse.json({ error: "knowledgeIds required" }, { status: 400 });

  const embeddingSettings = await getSettings("embedding");
  const embeddingProvider = createEmbeddingProvider(embeddingSettings);

  const t0 = Date.now();
  const queryVector = await embeddingProvider.embedText(query);
  const embedMs = Date.now() - t0;

  const t1 = Date.now();
  let chunks: unknown[] = [];
  let searchError: unknown = null;

  if (mode === "hybrid") {
    const { data, error } = await supabase.rpc("match_chunks_hybrid", {
      query_embedding: queryVector,
      query_text: query,
      knowledge_ids: knowledgeIds,
      match_threshold: threshold,
      match_count: limit,
    });
    chunks = data ?? [];
    searchError = error;
  } else {
    const { data, error } = await supabase.rpc("match_chunks", {
      query_embedding: queryVector,
      knowledge_ids: knowledgeIds,
      match_threshold: threshold,
      match_count: limit,
    });
    chunks = data ?? [];
    searchError = error;
  }

  const searchMs = Date.now() - t1;

  if (searchError) {
    return NextResponse.json({ error: searchError }, { status: 500 });
  }

  return NextResponse.json({
    query,
    mode,
    threshold,
    embed_ms: embedMs,
    search_ms: searchMs,
    total_returned: chunks.length,
    results: chunks,
  });
}

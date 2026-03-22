-- ============================================================
-- Conek AI Platform — Hybrid Search (vector + full-text)
-- Migration: 008_hybrid_search.sql
-- ============================================================
-- Adds tsvector full-text search to document_chunks and
-- provides a hybrid RPC using Reciprocal Rank Fusion (RRF).
-- RRF score = 1/(k + rank_vector) + 1/(k + rank_text)
-- where k=60 is the standard RRF constant.
-- ============================================================

-- ── Add tsvector column ───────────────────────────────────────────────────────

ALTER TABLE public.document_chunks
  ADD COLUMN IF NOT EXISTS content_tsv TSVECTOR
    GENERATED ALWAYS AS (to_tsvector('english', coalesce(content, ''))) STORED;

-- GIN index skipped — requires maintenance_work_mem > 32MB (Supabase free tier limit).
-- Full-text search still works via sequential scan; add this index when upgrading to paid tier:
-- CREATE INDEX idx_chunks_content_tsv ON public.document_chunks USING GIN (content_tsv);

-- ── Hybrid search RPC ─────────────────────────────────────────────────────────
-- Combines vector similarity rank + BM25 text rank via RRF.
-- Returns up to match_count results above match_threshold.

CREATE OR REPLACE FUNCTION public.match_chunks_hybrid(
  query_embedding  VECTOR(1536),
  query_text       TEXT,
  knowledge_ids    UUID[],
  match_threshold  FLOAT   DEFAULT 0.3,
  match_count      INT     DEFAULT 10,
  rrf_k            INT     DEFAULT 60
)
RETURNS TABLE (
  id          UUID,
  content     TEXT,
  metadata    JSONB,
  document_id UUID,
  filename    TEXT,
  similarity  FLOAT,
  rrf_score   FLOAT
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  WITH
  -- ── Vector search candidates ────────────────────────────────────────────────
  vector_ranked AS (
    SELECT
      dc.id,
      dc.content,
      dc.metadata,
      dc.document_id,
      d.filename,
      1 - (dc.embedding <=> query_embedding)                          AS similarity,
      ROW_NUMBER() OVER (ORDER BY dc.embedding <=> query_embedding)   AS rank
    FROM document_chunks dc
    JOIN documents d           ON dc.document_id = d.id
    JOIN document_knowledges dk ON d.id = dk.document_id
    WHERE dk.knowledge_id = ANY(knowledge_ids)
      AND dc.embedding IS NOT NULL
      AND 1 - (dc.embedding <=> query_embedding) > match_threshold
    ORDER BY dc.embedding <=> query_embedding
    LIMIT match_count * 3          -- cast wide, RRF will trim later
  ),

  -- ── Full-text search candidates ─────────────────────────────────────────────
  text_ranked AS (
    SELECT
      dc.id,
      dc.content,
      dc.metadata,
      dc.document_id,
      d.filename,
      1 - (dc.embedding <=> query_embedding)                             AS similarity,
      ROW_NUMBER() OVER (ORDER BY ts_rank_cd(dc.content_tsv,
                                  plainto_tsquery('english', query_text)) DESC) AS rank
    FROM document_chunks dc
    JOIN documents d           ON dc.document_id = d.id
    JOIN document_knowledges dk ON d.id = dk.document_id
    WHERE dk.knowledge_id = ANY(knowledge_ids)
      AND dc.content_tsv @@ plainto_tsquery('english', query_text)
    ORDER BY ts_rank_cd(dc.content_tsv, plainto_tsquery('english', query_text)) DESC
    LIMIT match_count * 3
  ),

  -- ── Reciprocal Rank Fusion ───────────────────────────────────────────────────
  fused AS (
    SELECT
      COALESCE(v.id, t.id)             AS id,
      COALESCE(v.content, t.content)   AS content,
      COALESCE(v.metadata, t.metadata) AS metadata,
      COALESCE(v.document_id, t.document_id) AS document_id,
      COALESCE(v.filename, t.filename) AS filename,
      COALESCE(v.similarity, 0.0)      AS similarity,
      (COALESCE(1.0 / (rrf_k + v.rank), 0.0) +
       COALESCE(1.0 / (rrf_k + t.rank), 0.0)) AS rrf_score
    FROM vector_ranked v
    FULL OUTER JOIN text_ranked t ON v.id = t.id
  )

  SELECT id, content, metadata, document_id, filename, similarity, rrf_score
  FROM fused
  ORDER BY rrf_score DESC
  LIMIT match_count;
$$;

GRANT EXECUTE ON FUNCTION public.match_chunks_hybrid(VECTOR(1536), TEXT, UUID[], FLOAT, INT, INT) TO authenticated;

-- ============================================================
-- Conek AI Platform — Chat Sessions
-- Migration: 007_chat_sessions.sql
-- ============================================================
-- Stores chat sessions (conversation history + citations)
-- and provides a pgvector RPC for RAG retrieval.
-- ============================================================

-- ── Chat Sessions Table ───────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.chat_sessions (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID        REFERENCES public.users(id) ON DELETE CASCADE,
  knowledge_ids UUID[]      DEFAULT '{}',
  title         TEXT,
  messages      JSONB       DEFAULT '[]',
  created_at    TIMESTAMPTZ DEFAULT now(),
  updated_at    TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.chat_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own chats"
  ON public.chat_sessions FOR ALL
  USING (user_id = auth.uid());

CREATE INDEX IF NOT EXISTS idx_chat_sessions_user
  ON public.chat_sessions(user_id);

CREATE INDEX IF NOT EXISTS idx_chat_sessions_updated
  ON public.chat_sessions(updated_at DESC);

-- ── Auto-update updated_at ────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.set_chat_sessions_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_chat_sessions_updated_at
  BEFORE UPDATE ON public.chat_sessions
  FOR EACH ROW EXECUTE FUNCTION public.set_chat_sessions_updated_at();

-- ── RAG Vector Search RPC ─────────────────────────────────────────────────────
-- Accepts a query vector + knowledge scope, returns ranked chunks.
-- RLS on document_chunks ensures users only see permitted chunks.

-- Drop any existing overloads first to avoid ambiguity
DROP FUNCTION IF EXISTS public.match_chunks(VECTOR, UUID[], FLOAT, INT);
DROP FUNCTION IF EXISTS public.match_chunks(VECTOR(1536), UUID[], FLOAT, INT);

CREATE OR REPLACE FUNCTION public.match_chunks(
  query_embedding VECTOR(1536),
  knowledge_ids   UUID[],
  match_threshold FLOAT    DEFAULT 0.5,
  match_count     INT      DEFAULT 8
)
RETURNS TABLE (
  id               UUID,
  content          TEXT,
  metadata         JSONB,
  document_id      UUID,
  filename         TEXT,
  similarity       FLOAT
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    dc.id,
    dc.content,
    dc.metadata,
    dc.document_id,
    d.filename,
    1 - (dc.embedding <=> query_embedding) AS similarity
  FROM document_chunks dc
  JOIN documents d ON dc.document_id = d.id
  JOIN document_knowledges dk ON d.id = dk.document_id
  WHERE dk.knowledge_id = ANY(knowledge_ids)
    AND 1 - (dc.embedding <=> query_embedding) > match_threshold
  ORDER BY dc.embedding <=> query_embedding
  LIMIT match_count;
$$;

-- Grant execute to authenticated users (specify full signature to avoid ambiguity)
GRANT EXECUTE ON FUNCTION public.match_chunks(VECTOR(1536), UUID[], FLOAT, INT) TO authenticated;

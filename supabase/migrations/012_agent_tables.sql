-- ============================================================
-- Conek AI Platform — Agent Tables
-- Migration: 012_agent_tables.sql
-- ============================================================
-- Creates all tables needed for the Personal Agent feature:
-- agents, profile files, memory, conversations, messages,
-- tools registry, agent↔tool assignments, and Telegram user mapping.
-- ============================================================

-- ── Agent Profiles Storage Bucket ─────────────────────────────────────────────

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'agent-profiles',
  'agent-profiles',
  false,
  1048576, -- 1 MB limit (text files only)
  ARRAY['text/plain', 'text/markdown']
)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Service role manages agent profiles"
  ON storage.objects FOR ALL
  USING (bucket_id = 'agent-profiles')
  WITH CHECK (bucket_id = 'agent-profiles');

-- ── Agents ────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.agents (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID        REFERENCES public.users(id) ON DELETE CASCADE,
  name        TEXT        NOT NULL DEFAULT 'My Agent',
  agent_type  TEXT        NOT NULL DEFAULT 'personal' CHECK (agent_type IN ('personal', 'specialist')),
  status      TEXT        NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at  TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_agents_user ON public.agents(user_id);

-- ── Agent Profile Files ────────────────────────────────────────────────────────
-- Stores references to profile files in Supabase Storage.
-- Actual file content is in the 'agent-profiles' storage bucket.

CREATE TABLE IF NOT EXISTS public.agent_profile_files (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id     UUID        REFERENCES public.agents(id) ON DELETE CASCADE,
  file_type    TEXT        NOT NULL CHECK (file_type IN ('PERSONA', 'INSTRUCTION', 'CONTEXT_GUIDE', 'MEMORY')),
  file_path    TEXT        NOT NULL, -- path in storage: {agent_id}/{file_type}.md
  content_hash TEXT,                 -- SHA-256 of content for cache invalidation
  updated_at   TIMESTAMPTZ DEFAULT now(),
  UNIQUE (agent_id, file_type)
);

CREATE INDEX IF NOT EXISTS idx_profile_files_agent ON public.agent_profile_files(agent_id);

-- ── Agent Memory Entries ───────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.agent_memory_entries (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id    UUID        REFERENCES public.agents(id) ON DELETE CASCADE,
  date        DATE        NOT NULL DEFAULT CURRENT_DATE,
  type        TEXT        NOT NULL DEFAULT 'daily' CHECK (type IN ('daily', 'curated')),
  content     TEXT        NOT NULL,
  tags        TEXT[]      DEFAULT '{}',
  entity_refs JSONB       DEFAULT '{}',
  confidence  FLOAT       DEFAULT 1.0 CHECK (confidence >= 0 AND confidence <= 1),
  embedding   VECTOR(1536),
  created_at  TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_memory_agent ON public.agent_memory_entries(agent_id);
CREATE INDEX IF NOT EXISTS idx_memory_agent_date ON public.agent_memory_entries(agent_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_memory_embedding
  ON public.agent_memory_entries
  USING ivfflat (embedding vector_cosine_ops) WITH (lists = 50);

-- ── Agent Conversations ────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.agent_conversations (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id        UUID        REFERENCES public.agents(id) ON DELETE CASCADE,
  user_id         UUID        REFERENCES public.users(id) ON DELETE CASCADE,
  channel         TEXT        NOT NULL DEFAULT 'web' CHECK (channel IN ('web', 'telegram', 'whatsapp', 'slack')),
  channel_chat_id TEXT,               -- e.g. Telegram chat_id
  title           TEXT,               -- auto-generated from first message
  status          TEXT        NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  created_at      TIMESTAMPTZ DEFAULT now(),
  updated_at      TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_conversations_user ON public.agent_conversations(user_id);
CREATE INDEX IF NOT EXISTS idx_conversations_agent ON public.agent_conversations(agent_id);
CREATE INDEX IF NOT EXISTS idx_conversations_updated ON public.agent_conversations(updated_at DESC);

CREATE OR REPLACE FUNCTION public.set_agent_conversations_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_agent_conversations_updated_at
  BEFORE UPDATE ON public.agent_conversations
  FOR EACH ROW EXECUTE FUNCTION public.set_agent_conversations_updated_at();

-- ── Agent Messages ─────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.agent_messages (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID        REFERENCES public.agent_conversations(id) ON DELETE CASCADE,
  sender_type     TEXT        NOT NULL CHECK (sender_type IN ('user', 'agent', 'tool')),
  sender_id       TEXT,               -- user_id or tool_name
  content_type    TEXT        NOT NULL DEFAULT 'text' CHECK (content_type IN ('text', 'tool_call', 'tool_result')),
  text_content    TEXT,
  structured_data JSONB       DEFAULT '{}',
  created_at      TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_messages_conversation ON public.agent_messages(conversation_id, created_at ASC);

-- ── Tools Registry ────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.tools (
  id                UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  name              TEXT        NOT NULL UNIQUE,
  description       TEXT        NOT NULL,
  input_schema      JSONB       NOT NULL DEFAULT '{}',
  risk_level        TEXT        NOT NULL DEFAULT 'low' CHECK (risk_level IN ('low', 'medium', 'high')),
  requires_approval BOOLEAN     NOT NULL DEFAULT false,
  status            TEXT        NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at        TIMESTAMPTZ DEFAULT now()
);

-- ── Agent ↔ Tool Assignment ────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.agent_tools (
  agent_id UUID REFERENCES public.agents(id) ON DELETE CASCADE,
  tool_id  UUID REFERENCES public.tools(id) ON DELETE CASCADE,
  config   JSONB DEFAULT '{}',
  PRIMARY KEY (agent_id, tool_id)
);

-- ── Telegram User Mapping ─────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.telegram_users (
  telegram_user_id BIGINT      PRIMARY KEY,
  user_id          UUID        REFERENCES public.users(id) ON DELETE CASCADE,
  username         TEXT,
  first_name       TEXT,
  created_at       TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_telegram_users_user ON public.telegram_users(user_id);

-- ── Auto-create Personal Agent on User Creation ───────────────────────────────

CREATE OR REPLACE FUNCTION public.create_personal_agent_for_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  new_agent_id UUID;
BEGIN
  INSERT INTO public.agents (user_id, name, agent_type, status)
  VALUES (NEW.id, 'Personal Agent', 'personal', 'active')
  RETURNING id INTO new_agent_id;

  -- Register default tools (populated in migration 014)
  INSERT INTO public.agent_tools (agent_id, tool_id, config)
  SELECT new_agent_id, t.id, '{}'::jsonb
  FROM public.tools t
  WHERE t.status = 'active';

  RETURN NEW;
END;
$$;

-- Only create trigger if not already exists
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgname = 'trg_create_personal_agent'
  ) THEN
    CREATE TRIGGER trg_create_personal_agent
      AFTER INSERT ON public.users
      FOR EACH ROW EXECUTE FUNCTION public.create_personal_agent_for_user();
  END IF;
END;
$$;

-- ── Memory Semantic Search RPC ─────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.match_agent_memory(
  p_agent_id      UUID,
  query_embedding VECTOR(1536),
  match_threshold FLOAT   DEFAULT 0.6,
  match_count     INT     DEFAULT 5
)
RETURNS TABLE (
  id          UUID,
  content     TEXT,
  tags        TEXT[],
  entity_refs JSONB,
  type        TEXT,
  date        DATE,
  similarity  FLOAT
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    am.id,
    am.content,
    am.tags,
    am.entity_refs,
    am.type,
    am.date,
    1 - (am.embedding <=> query_embedding) AS similarity
  FROM agent_memory_entries am
  WHERE am.agent_id = p_agent_id
    AND am.embedding IS NOT NULL
    AND 1 - (am.embedding <=> query_embedding) > match_threshold
  ORDER BY am.embedding <=> query_embedding
  LIMIT match_count;
$$;

GRANT EXECUTE ON FUNCTION public.match_agent_memory(UUID, VECTOR(1536), FLOAT, INT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.match_agent_memory(UUID, VECTOR(1536), FLOAT, INT) TO service_role;

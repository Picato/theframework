-- ============================================================
-- Conek AI Platform — Initial Schema
-- Migration: 001_initial_schema.sql
-- ============================================================

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS vector;

-- ============================================================
-- CORE ENTITIES
-- ============================================================

-- Users (mirrors Supabase Auth users)
CREATE TABLE IF NOT EXISTS users (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email       TEXT UNIQUE NOT NULL,
  name        TEXT,
  role        TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Groups (access control containers)
CREATE TABLE IF NOT EXISTS groups (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT NOT NULL,
  description TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Knowledges (collections of documents)
CREATE TABLE IF NOT EXISTS knowledges (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT NOT NULL,
  description TEXT,
  created_by  UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Documents (uploaded files)
CREATE TABLE IF NOT EXISTS documents (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  filename     TEXT NOT NULL,
  content_type TEXT,
  file_path    TEXT,
  status       TEXT NOT NULL DEFAULT 'pending'
                 CHECK (status IN ('pending', 'processing', 'ready', 'error')),
  uploaded_by  UUID REFERENCES users(id) ON DELETE SET NULL,
  metadata     JSONB NOT NULL DEFAULT '{}',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================
-- JUNCTION TABLES
-- ============================================================

-- User ↔ Group membership
CREATE TABLE IF NOT EXISTS user_groups (
  user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  group_id   UUID NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  joined_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, group_id)
);

-- Knowledge ↔ Group access grants
CREATE TABLE IF NOT EXISTS knowledge_groups (
  knowledge_id  UUID NOT NULL REFERENCES knowledges(id) ON DELETE CASCADE,
  group_id      UUID NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  granted_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (knowledge_id, group_id)
);

-- Document ↔ Knowledge membership
CREATE TABLE IF NOT EXISTS document_knowledges (
  document_id   UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  knowledge_id  UUID NOT NULL REFERENCES knowledges(id) ON DELETE CASCADE,
  added_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (document_id, knowledge_id)
);

-- ============================================================
-- VECTOR STORE
-- ============================================================

-- Document chunks with pgvector embeddings (Gemini Embedding 2, 1536 dims)
CREATE TABLE IF NOT EXISTS document_chunks (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id  UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  chunk_index  INTEGER NOT NULL,
  content      TEXT NOT NULL,
  metadata     JSONB NOT NULL DEFAULT '{}',
  embedding    VECTOR(1536),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- IVFFlat index for cosine similarity search
CREATE INDEX IF NOT EXISTS idx_chunks_embedding
  ON document_chunks USING ivfflat (embedding vector_cosine_ops)
  WITH (lists = 100);

CREATE INDEX IF NOT EXISTS idx_chunks_document
  ON document_chunks(document_id);

CREATE INDEX IF NOT EXISTS idx_documents_status
  ON documents(status);

CREATE INDEX IF NOT EXISTS idx_user_groups_user
  ON user_groups(user_id);

CREATE INDEX IF NOT EXISTS idx_knowledge_groups_knowledge
  ON knowledge_groups(knowledge_id);

CREATE INDEX IF NOT EXISTS idx_document_knowledges_knowledge
  ON document_knowledges(knowledge_id);

-- ============================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================

ALTER TABLE users              ENABLE ROW LEVEL SECURITY;
ALTER TABLE groups             ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledges         ENABLE ROW LEVEL SECURITY;
ALTER TABLE documents          ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_chunks    ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_groups        ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_groups   ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_knowledges ENABLE ROW LEVEL SECURITY;

-- ── users ────────────────────────────────────────────────────

-- Users can read their own profile
CREATE POLICY "users_select_own"
  ON users FOR SELECT
  USING (id = auth.uid());

-- Admins can read all users
CREATE POLICY "users_select_admin"
  ON users FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM users u WHERE u.id = auth.uid() AND u.role = 'admin'
    )
  );

-- Users can update their own profile (name only, not role)
CREATE POLICY "users_update_own"
  ON users FOR UPDATE
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid() AND role = (SELECT role FROM users WHERE id = auth.uid()));

-- ── groups ───────────────────────────────────────────────────

-- Users can see groups they belong to
CREATE POLICY "groups_select_member"
  ON groups FOR SELECT
  USING (
    id IN (
      SELECT group_id FROM user_groups WHERE user_id = auth.uid()
    )
  );

-- Admins can manage all groups
CREATE POLICY "groups_all_admin"
  ON groups FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM users u WHERE u.id = auth.uid() AND u.role = 'admin'
    )
  );

-- ── knowledges ───────────────────────────────────────────────

-- Users can see knowledges accessible via their groups
CREATE POLICY "knowledges_select_permitted"
  ON knowledges FOR SELECT
  USING (
    id IN (
      SELECT kg.knowledge_id
      FROM knowledge_groups kg
      JOIN user_groups ug ON kg.group_id = ug.group_id
      WHERE ug.user_id = auth.uid()
    )
  );

-- Admins can manage all knowledges
CREATE POLICY "knowledges_all_admin"
  ON knowledges FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM users u WHERE u.id = auth.uid() AND u.role = 'admin'
    )
  );

-- ── documents ────────────────────────────────────────────────

-- Users can see documents accessible via their groups → knowledges
CREATE POLICY "documents_select_permitted"
  ON documents FOR SELECT
  USING (
    id IN (
      SELECT dk.document_id
      FROM document_knowledges dk
      JOIN knowledge_groups kg ON dk.knowledge_id = kg.knowledge_id
      JOIN user_groups ug ON kg.group_id = ug.group_id
      WHERE ug.user_id = auth.uid()
    )
  );

-- Users can upload documents (insert)
CREATE POLICY "documents_insert_permitted"
  ON documents FOR INSERT
  WITH CHECK (uploaded_by = auth.uid());

-- Admins can manage all documents
CREATE POLICY "documents_all_admin"
  ON documents FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM users u WHERE u.id = auth.uid() AND u.role = 'admin'
    )
  );

-- ── document_chunks ──────────────────────────────────────────

-- Users can see chunks from permitted documents
CREATE POLICY "chunks_select_permitted"
  ON document_chunks FOR SELECT
  USING (
    document_id IN (
      SELECT dk.document_id
      FROM document_knowledges dk
      JOIN knowledge_groups kg ON dk.knowledge_id = kg.knowledge_id
      JOIN user_groups ug ON kg.group_id = ug.group_id
      WHERE ug.user_id = auth.uid()
    )
  );

-- Service role (cloud backend) inserts chunks — allowed via service role key
-- No INSERT policy needed for anon/authenticated; backend uses service role

-- ── user_groups ──────────────────────────────────────────────

CREATE POLICY "user_groups_select_own"
  ON user_groups FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY "user_groups_all_admin"
  ON user_groups FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM users u WHERE u.id = auth.uid() AND u.role = 'admin'
    )
  );

-- ── knowledge_groups ─────────────────────────────────────────

CREATE POLICY "knowledge_groups_select_permitted"
  ON knowledge_groups FOR SELECT
  USING (
    group_id IN (
      SELECT group_id FROM user_groups WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "knowledge_groups_all_admin"
  ON knowledge_groups FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM users u WHERE u.id = auth.uid() AND u.role = 'admin'
    )
  );

-- ── document_knowledges ──────────────────────────────────────

CREATE POLICY "document_knowledges_select_permitted"
  ON document_knowledges FOR SELECT
  USING (
    knowledge_id IN (
      SELECT kg.knowledge_id
      FROM knowledge_groups kg
      JOIN user_groups ug ON kg.group_id = ug.group_id
      WHERE ug.user_id = auth.uid()
    )
  );

CREATE POLICY "document_knowledges_all_admin"
  ON document_knowledges FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM users u WHERE u.id = auth.uid() AND u.role = 'admin'
    )
  );

-- ============================================================
-- STORAGE BUCKETS (run via Supabase Dashboard or CLI)
-- ============================================================
-- INSERT INTO storage.buckets (id, name, public) VALUES ('documents', 'documents', false);
--
-- Storage RLS (attach after bucket creation):
-- CREATE POLICY "Authenticated users can upload documents"
--   ON storage.objects FOR INSERT
--   WITH CHECK (bucket_id = 'documents' AND auth.role() = 'authenticated');
--
-- CREATE POLICY "Users can read permitted documents"
--   ON storage.objects FOR SELECT
--   USING (
--     bucket_id = 'documents'
--     AND auth.role() = 'authenticated'
--   );

-- ============================================================
-- HELPER FUNCTION: auto-create user record on signup
-- ============================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.users (id, email, name, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data ->> 'name', split_part(NEW.email, '@', 1)),
    'member'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

-- Trigger: fire after a new Supabase Auth user is created
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================================
-- VECTOR SEARCH HELPER FUNCTION
-- ============================================================
CREATE OR REPLACE FUNCTION match_chunks(
  query_embedding  VECTOR(1536),
  match_threshold  FLOAT   DEFAULT 0.7,
  match_count      INTEGER DEFAULT 5
)
RETURNS TABLE (
  id          UUID,
  document_id UUID,
  chunk_index INTEGER,
  content     TEXT,
  metadata    JSONB,
  similarity  FLOAT
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT
    dc.id,
    dc.document_id,
    dc.chunk_index,
    dc.content,
    dc.metadata,
    1 - (dc.embedding <=> query_embedding) AS similarity
  FROM document_chunks dc
  WHERE 1 - (dc.embedding <=> query_embedding) > match_threshold
  ORDER BY dc.embedding <=> query_embedding
  LIMIT match_count;
END;
$$;

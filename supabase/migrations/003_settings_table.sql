-- ============================================================
-- Conek AI Platform — Platform Settings Table
-- Migration: 003_settings_table.sql
-- ============================================================
-- Stores RAG pipeline configuration (embedding model,
-- system prompt, chunking strategy) as key-value JSONB rows.
-- The cloud processor reads these at runtime to determine
-- which model/strategy to use when processing documents.
-- ============================================================

CREATE TABLE IF NOT EXISTS settings (
  key         TEXT        PRIMARY KEY,
  value       JSONB       NOT NULL,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by  UUID        REFERENCES users(id) ON DELETE SET NULL
);

-- ── RLS ───────────────────────────────────────────────────────────────────────

ALTER TABLE settings ENABLE ROW LEVEL SECURITY;

-- Any authenticated user can read settings (processor also needs SELECT)
CREATE POLICY "settings_select_authenticated"
  ON settings FOR SELECT
  USING (auth.role() = 'authenticated');

-- Only admins can insert/update/delete
CREATE POLICY "settings_all_admin"
  ON settings FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM users u WHERE u.id = auth.uid() AND u.role = 'admin'
    )
  );

-- ── Seed: Default Configuration ───────────────────────────────────────────────

INSERT INTO settings (key, value) VALUES

-- Embedding model config
('embedding', '{
  "provider": "gemini",
  "model": "gemini-embedding-2-preview",
  "dimensions": 1536
}'::jsonb),

-- RAG system prompt
('prompt_template', '{
  "system": "You are a helpful AI assistant for an enterprise platform.\nYou answer questions based strictly on the provided document excerpts (context).\n\nRules:\n- Only answer based on the provided context.\n- If the context does not contain enough information, say so clearly.\n- Cite your sources by referencing document names and chunk indices.\n- Be concise and professional.\n- Do not hallucinate or add information not present in the context.\n\nWhen citing, use the format: [Source: <document_name>, chunk <chunk_index>]"
}'::jsonb),

-- Chunking configuration per content type
('chunking', '{
  "pdf":      { "strategy": "page_split",       "chunk_size": 500, "overlap": 50 },
  "docx":     { "strategy": "heading_sections",  "chunk_size": 500, "overlap": 50 },
  "txt":      { "strategy": "fixed_size",        "chunk_size": 500, "overlap": 50 },
  "html":     { "strategy": "heading_sections",  "chunk_size": 500, "overlap": 50 },
  "markdown": { "strategy": "heading_sections",  "chunk_size": 500, "overlap": 50 },
  "default":  { "strategy": "fixed_size",        "chunk_size": 500, "overlap": 50 }
}'::jsonb)

ON CONFLICT (key) DO NOTHING;

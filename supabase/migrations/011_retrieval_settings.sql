-- ============================================================
-- Conek AI Platform — Retrieval Settings
-- Migration: 011_retrieval_settings.sql
-- ============================================================
-- Seeds default retrieval parameters into the settings table.
-- Admins can change these via the RAG Config page.
-- ============================================================

INSERT INTO settings (key, value) VALUES
  ('retrieval', '{"match_threshold": 0.4, "match_count": 10}'::jsonb)
ON CONFLICT (key) DO NOTHING;

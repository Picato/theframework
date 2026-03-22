-- ============================================================
-- Conek AI Platform — Fix RLS Infinite Recursion (live DB patch)
-- Migration: 006_fix_rls_recursion.sql
-- ============================================================
-- On the live database, migration 004 was initially applied with
-- buggy policies that caused infinite recursion (42P17).
-- This migration replaces those policies with the correct versions.
--
-- On a fresh db reset, 004 already creates the correct policies,
-- so the DROP IF EXISTS + CREATE here is a safe no-op.
--
-- All statements are idempotent (DROP IF EXISTS before CREATE).
-- ============================================================

CREATE OR REPLACE FUNCTION public.is_own_document(doc_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.documents
    WHERE id = doc_id AND uploaded_by = auth.uid()
  );
$$;

DROP POLICY IF EXISTS "document_knowledges_insert_permitted" ON document_knowledges;
CREATE POLICY "document_knowledges_insert_permitted"
  ON document_knowledges FOR INSERT
  WITH CHECK (
    knowledge_id IN (
      SELECT kg.knowledge_id
      FROM knowledge_groups kg
      JOIN user_groups ug ON kg.group_id = ug.group_id
      WHERE ug.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "document_knowledges_delete_own" ON document_knowledges;
CREATE POLICY "document_knowledges_delete_own"
  ON document_knowledges FOR DELETE
  USING (public.is_own_document(document_id));

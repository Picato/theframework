-- ============================================================
-- Conek AI Platform — Document Upload RLS Policies
-- Migration: 004_document_upload_policy.sql
-- ============================================================
-- Grants authenticated users the ability to:
--   - Update their own document metadata
--   - Delete their own documents (cascades to chunks + knowledges)
--   - Link documents to knowledge bases they can access
--   - Unlink / delete those junction rows
--
-- DESIGN NOTE: Policies on document_knowledges must NOT reference
-- the documents table directly, because documents_select_permitted
-- queries document_knowledges — creating an infinite recursion.
-- The is_own_document() SECURITY DEFINER function breaks the cycle
-- by querying documents without going through its SELECT policy.
--
-- All statements are idempotent (DROP IF EXISTS before CREATE).
-- ============================================================

-- ── Helper: ownership check that bypasses RLS on documents ───────────────────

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

-- ── documents policies ────────────────────────────────────────────────────────

DROP POLICY IF EXISTS "documents_update_own" ON documents;
CREATE POLICY "documents_update_own"
  ON documents FOR UPDATE
  USING (uploaded_by = auth.uid())
  WITH CHECK (uploaded_by = auth.uid());

DROP POLICY IF EXISTS "documents_delete_own" ON documents;
CREATE POLICY "documents_delete_own"
  ON documents FOR DELETE
  USING (uploaded_by = auth.uid());

-- ── document_knowledges policies ─────────────────────────────────────────────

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

-- ============================================================
-- Conek AI Platform — Allow users to SELECT their own documents
-- Migration: 009_documents_select_own.sql
-- ============================================================
-- The existing documents_select_permitted policy only allows
-- viewing documents accessible via the group → knowledge chain.
-- This means a user who uploaded a document cannot SELECT it
-- in the delete API if they are not in a group that has access
-- to that knowledge, causing 404 on their own documents.
--
-- Fix: add a policy so owners can always SELECT their own docs.
-- ============================================================

DROP POLICY IF EXISTS "documents_select_own" ON documents;
CREATE POLICY "documents_select_own"
  ON documents FOR SELECT
  USING (uploaded_by = auth.uid());

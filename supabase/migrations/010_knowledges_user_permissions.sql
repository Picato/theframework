-- ============================================================
-- Conek AI Platform — Knowledge Base User Permissions
-- Migration: 010_knowledges_user_permissions.sql
-- ============================================================
-- Allows regular users (not just admins) to:
--   - See their own knowledge bases (even without group access)
--   - Create knowledge bases (with themselves as creator)
--   - Update and delete knowledge bases they created
-- ============================================================

DROP POLICY IF EXISTS "knowledges_select_own" ON knowledges;
CREATE POLICY "knowledges_select_own"
  ON knowledges FOR SELECT
  USING (created_by = auth.uid());

DROP POLICY IF EXISTS "knowledges_insert_own" ON knowledges;
CREATE POLICY "knowledges_insert_own"
  ON knowledges FOR INSERT
  WITH CHECK (created_by = auth.uid());

DROP POLICY IF EXISTS "knowledges_update_own" ON knowledges;
CREATE POLICY "knowledges_update_own"
  ON knowledges FOR UPDATE
  USING (created_by = auth.uid())
  WITH CHECK (created_by = auth.uid());

DROP POLICY IF EXISTS "knowledges_delete_own" ON knowledges;
CREATE POLICY "knowledges_delete_own"
  ON knowledges FOR DELETE
  USING (created_by = auth.uid());

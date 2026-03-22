-- ============================================================
-- Conek AI Platform — Admin RLS Policies
-- Migration: 002_admin_rls.sql
-- ============================================================
-- The initial schema (001) already grants admins SELECT on users,
-- and FOR ALL on groups/knowledges/documents/junction tables.
-- This migration adds the missing UPDATE/DELETE for the users table
-- so admins can change roles and manage user records.
-- ============================================================

-- Allow admins to update any user (including role changes)
CREATE POLICY "users_update_admin"
  ON users FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM users u WHERE u.id = auth.uid() AND u.role = 'admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM users u WHERE u.id = auth.uid() AND u.role = 'admin'
    )
  );

-- Allow admins to delete users
CREATE POLICY "users_delete_admin"
  ON users FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM users u WHERE u.id = auth.uid() AND u.role = 'admin'
    )
  );

-- ============================================================
-- NOTES
-- ============================================================
-- All other tables already have admin FOR ALL policies in 001:
--   groups             → groups_all_admin
--   knowledges         → knowledges_all_admin
--   documents          → documents_all_admin
--   user_groups        → user_groups_all_admin
--   knowledge_groups   → knowledge_groups_all_admin
--   document_knowledges → document_knowledges_all_admin
--
-- To promote the first user to admin, run in Supabase SQL editor:
--   UPDATE users SET role = 'admin' WHERE email = 'your@email.com';
-- ============================================================

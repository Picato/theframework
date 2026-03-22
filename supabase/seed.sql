-- ============================================================
-- Conek AI Platform — Demo Seed Data
-- ============================================================
-- Run AFTER applying 001_initial_schema.sql
-- NOTE: This creates demo data directly in the users table.
-- In production, users are created via Supabase Auth.

-- Demo groups
INSERT INTO groups (id, name, description) VALUES
  ('11111111-0000-0000-0000-000000000001', 'Engineering', 'Engineering team — full platform access'),
  ('11111111-0000-0000-0000-000000000002', 'Sales', 'Sales team — knowledge base read access'),
  ('11111111-0000-0000-0000-000000000003', 'HR', 'HR team — HR documents only')
ON CONFLICT DO NOTHING;

-- Demo knowledges
INSERT INTO knowledges (id, name, description) VALUES
  ('22222222-0000-0000-0000-000000000001', 'Company Policies', 'HR policies, leave, conduct guidelines'),
  ('22222222-0000-0000-0000-000000000002', 'Product Documentation', 'Technical specs, API docs, architecture'),
  ('22222222-0000-0000-0000-000000000003', 'Sales Playbook', 'Pitch decks, case studies, competitive analysis')
ON CONFLICT DO NOTHING;

-- Knowledge ↔ Group access
INSERT INTO knowledge_groups (knowledge_id, group_id) VALUES
  ('22222222-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000001'),  -- Engineering → Company Policies
  ('22222222-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000003'),  -- HR → Company Policies
  ('22222222-0000-0000-0000-000000000002', '11111111-0000-0000-0000-000000000001'),  -- Engineering → Product Docs
  ('22222222-0000-0000-0000-000000000003', '11111111-0000-0000-0000-000000000001'),  -- Engineering → Sales Playbook
  ('22222222-0000-0000-0000-000000000003', '11111111-0000-0000-0000-000000000002')   -- Sales → Sales Playbook
ON CONFLICT DO NOTHING;

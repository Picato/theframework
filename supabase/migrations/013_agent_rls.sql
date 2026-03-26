-- ============================================================
-- Conek AI Platform — Agent Row Level Security
-- Migration: 013_agent_rls.sql
-- ============================================================
-- Enables RLS on all agent tables and creates policies so
-- users can only see/modify their own agent data.
-- ============================================================

-- ── Enable RLS ────────────────────────────────────────────────────────────────

ALTER TABLE public.agents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_profile_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_memory_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tools ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_tools ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.telegram_users ENABLE ROW LEVEL SECURITY;

-- ── Agents ────────────────────────────────────────────────────────────────────

CREATE POLICY "Users see own agent"
  ON public.agents FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY "Users update own agent"
  ON public.agents FOR UPDATE
  USING (user_id = auth.uid());

-- ── Agent Profile Files ────────────────────────────────────────────────────────

CREATE POLICY "Users see own agent profile files"
  ON public.agent_profile_files FOR SELECT
  USING (
    agent_id IN (SELECT id FROM public.agents WHERE user_id = auth.uid())
  );

CREATE POLICY "Users update own agent profile files"
  ON public.agent_profile_files FOR UPDATE
  USING (
    agent_id IN (SELECT id FROM public.agents WHERE user_id = auth.uid())
  );

CREATE POLICY "Users insert own agent profile files"
  ON public.agent_profile_files FOR INSERT
  WITH CHECK (
    agent_id IN (SELECT id FROM public.agents WHERE user_id = auth.uid())
  );

-- ── Agent Memory Entries ───────────────────────────────────────────────────────

CREATE POLICY "Users see own agent memory"
  ON public.agent_memory_entries FOR SELECT
  USING (
    agent_id IN (SELECT id FROM public.agents WHERE user_id = auth.uid())
  );

CREATE POLICY "Users delete own agent memory"
  ON public.agent_memory_entries FOR DELETE
  USING (
    agent_id IN (SELECT id FROM public.agents WHERE user_id = auth.uid())
  );

-- ── Agent Conversations ────────────────────────────────────────────────────────

CREATE POLICY "Users see own conversations"
  ON public.agent_conversations FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY "Users update own conversations"
  ON public.agent_conversations FOR UPDATE
  USING (user_id = auth.uid());

CREATE POLICY "Users delete own conversations"
  ON public.agent_conversations FOR DELETE
  USING (user_id = auth.uid());

-- ── Agent Messages ─────────────────────────────────────────────────────────────

CREATE POLICY "Users see messages in own conversations"
  ON public.agent_messages FOR SELECT
  USING (
    conversation_id IN (
      SELECT id FROM public.agent_conversations WHERE user_id = auth.uid()
    )
  );

-- ── Tools Registry — readable by all authenticated users ─────────────────────

CREATE POLICY "All authenticated users see active tools"
  ON public.tools FOR SELECT
  TO authenticated
  USING (status = 'active');

-- ── Agent Tools Assignment ────────────────────────────────────────────────────

CREATE POLICY "Users see own agent tools"
  ON public.agent_tools FOR SELECT
  USING (
    agent_id IN (SELECT id FROM public.agents WHERE user_id = auth.uid())
  );

-- ── Telegram User Mapping ─────────────────────────────────────────────────────

CREATE POLICY "Users see own Telegram mapping"
  ON public.telegram_users FOR SELECT
  USING (user_id = auth.uid());

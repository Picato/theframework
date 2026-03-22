-- ============================================================
-- Conek AI Platform — Storage Buckets
-- Migration: 005_storage_buckets.sql
-- ============================================================
-- Creates the 'documents' private bucket and attaches RLS
-- policies so authenticated users can upload and read files.
-- The cloud processor backend uses the service role key and
-- therefore bypasses these policies automatically.
-- ============================================================

-- Create private bucket (public = false means no direct public URL access)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'documents',
  'documents',
  false,
  52428800, -- 50 MB limit per file
  ARRAY[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/msword',
    'text/plain',
    'text/html',
    'text/markdown',
    'text/x-markdown',
    'image/png',
    'image/jpeg',
    'image/webp'
  ]
)
ON CONFLICT (id) DO NOTHING;

-- ── Storage RLS Policies ──────────────────────────────────────────────────────

-- Authenticated users can upload files
CREATE POLICY "Authenticated users can upload documents"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'documents'
    AND auth.role() = 'authenticated'
  );

-- Authenticated users can read any file in the bucket
-- (document-level access is enforced at the documents/chunks table level via RLS)
CREATE POLICY "Authenticated users can read documents"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'documents'
    AND auth.role() = 'authenticated'
  );

-- Users can delete their own uploaded files
-- File path starts with knowledge_id/uuid-filename — ownership is tracked in documents table
CREATE POLICY "Authenticated users can delete documents"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'documents'
    AND auth.role() = 'authenticated'
  );

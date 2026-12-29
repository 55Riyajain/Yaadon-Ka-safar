-- Feature 02: Record a Memory — Reuse existing public.memories table, add indexes & Supabase RLS
-- Safe and idempotent to run alongside migrations 003..006.

CREATE TABLE IF NOT EXISTS public.memories (
  id VARCHAR(36) PRIMARY KEY,
  family_id VARCHAR(36) NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  family_member_id VARCHAR(36) REFERENCES public.family_members(id) ON DELETE SET NULL,
  recorded_by_user_id VARCHAR(36) REFERENCES public.users(id) ON DELETE SET NULL,
  title VARCHAR(200) NOT NULL,
  description TEXT,
  language VARCHAR(16) NOT NULL DEFAULT 'hi-IN',
  category VARCHAR(60) NOT NULL DEFAULT 'Family',
  location VARCHAR(150),
  memory_date DATE NOT NULL DEFAULT CURRENT_DATE,
  original_audio_path VARCHAR(500),
  original_audio_url TEXT,
  narrated_audio_path VARCHAR(500),
  narrated_audio_url TEXT,
  transcript TEXT,
  generated_story TEXT,
  duration_sec INTEGER NOT NULL DEFAULT 0 CHECK (duration_sec >= 0),
  is_favorite BOOLEAN NOT NULL DEFAULT FALSE,
  ai_category VARCHAR(60),
  ai_tags TEXT,
  sensitivity_level VARCHAR(32),
  requires_review BOOLEAN NOT NULL DEFAULT FALSE,
  has_recording_consent BOOLEAN NOT NULL DEFAULT FALSE,
  voice_cloning_consent BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_memories_family_date
  ON public.memories (family_id, memory_date DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_memories_member
  ON public.memories (family_member_id);
CREATE INDEX IF NOT EXISTS idx_memories_recorded_by
  ON public.memories (recorded_by_user_id);
CREATE INDEX IF NOT EXISTS idx_memories_category
  ON public.memories (family_id, category);

ALTER TABLE public.memories ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS memories_workspace_all ON public.memories;
CREATE POLICY memories_workspace_all ON public.memories
  FOR ALL
  USING (
    family_id IN (
      SELECT u.family_id FROM public.users u WHERE u.id = auth.uid()::text
    )
  )
  WITH CHECK (
    family_id IN (
      SELECT u.family_id FROM public.users u WHERE u.id = auth.uid()::text
    )
  );

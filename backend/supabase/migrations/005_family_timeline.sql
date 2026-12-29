-- Feature 05: Family Timeline Schema & Supabase Row Level Security
-- Safe to run on top of migrations 001..004.

CREATE TABLE IF NOT EXISTS public.family_events (
  id VARCHAR(36) PRIMARY KEY,
  workspace_id VARCHAR(36) NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  user_id VARCHAR(36) REFERENCES public.users(id) ON DELETE SET NULL,
  title VARCHAR(180) NOT NULL,
  category VARCHAR(48) NOT NULL DEFAULT 'Life Milestone'
    CHECK (category IN (
      'Birthday', 'Wedding', 'Anniversary', 'Family Trip',
      'Festival', 'Graduation', 'Family Reunion', 'Life Milestone', 'Other'
    )),
  event_date DATE NOT NULL,
  year INTEGER NOT NULL CHECK (year >= 1700 AND year <= 2100),
  location VARCHAR(160),
  city VARCHAR(120),
  generation VARCHAR(64),
  description TEXT,
  ai_story TEXT,
  ai_summary TEXT,
  translated_description TEXT,
  translated_language VARCHAR(24),
  is_milestone BOOLEAN NOT NULL DEFAULT TRUE,
  source VARCHAR(32) NOT NULL DEFAULT 'manual',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_family_events_workspace_date
  ON public.family_events (workspace_id, event_date);
CREATE INDEX IF NOT EXISTS idx_family_events_workspace_year
  ON public.family_events (workspace_id, year);
CREATE INDEX IF NOT EXISTS idx_family_events_workspace_category
  ON public.family_events (workspace_id, category);
CREATE INDEX IF NOT EXISTS idx_family_events_workspace_city
  ON public.family_events (workspace_id, city);

CREATE TABLE IF NOT EXISTS public.event_family_members (
  id VARCHAR(36) PRIMARY KEY,
  workspace_id VARCHAR(36) NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  user_id VARCHAR(36) REFERENCES public.users(id) ON DELETE SET NULL,
  event_id VARCHAR(36) NOT NULL REFERENCES public.family_events(id) ON DELETE CASCADE,
  family_member_id VARCHAR(36) NOT NULL REFERENCES public.family_members(id) ON DELETE CASCADE,
  role_note VARCHAR(120),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_event_family_member_pair UNIQUE (event_id, family_member_id)
);

CREATE INDEX IF NOT EXISTS idx_event_family_members_event
  ON public.event_family_members (event_id);
CREATE INDEX IF NOT EXISTS idx_event_family_members_member
  ON public.event_family_members (family_member_id);

CREATE TABLE IF NOT EXISTS public.event_photos (
  id VARCHAR(36) PRIMARY KEY,
  workspace_id VARCHAR(36) NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  user_id VARCHAR(36) REFERENCES public.users(id) ON DELETE SET NULL,
  event_id VARCHAR(36) NOT NULL REFERENCES public.family_events(id) ON DELETE CASCADE,
  photo_id VARCHAR(36) REFERENCES public.family_photos(id) ON DELETE SET NULL,
  storage_path VARCHAR(500),
  photo_url VARCHAR(500),
  caption VARCHAR(240),
  mime_type VARCHAR(80),
  file_size INTEGER NOT NULL DEFAULT 0 CHECK (file_size >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_event_photos_event
  ON public.event_photos (event_id);

CREATE TABLE IF NOT EXISTS public.event_memories (
  id VARCHAR(36) PRIMARY KEY,
  workspace_id VARCHAR(36) NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  user_id VARCHAR(36) REFERENCES public.users(id) ON DELETE SET NULL,
  event_id VARCHAR(36) NOT NULL REFERENCES public.family_events(id) ON DELETE CASCADE,
  memory_id VARCHAR(36) NOT NULL REFERENCES public.memories(id) ON DELETE CASCADE,
  note VARCHAR(240),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_event_memory_pair UNIQUE (event_id, memory_id)
);

CREATE INDEX IF NOT EXISTS idx_event_memories_event
  ON public.event_memories (event_id);
CREATE INDEX IF NOT EXISTS idx_event_memories_memory
  ON public.event_memories (memory_id);

-- Row Level Security (RLS)
ALTER TABLE public.family_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_family_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_memories ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'family_events',
    'event_family_members',
    'event_photos',
    'event_memories'
  ]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I_workspace_all ON public.%I', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY %I_workspace_all ON public.%I
         FOR ALL
         USING (
           workspace_id IN (
             SELECT u.family_id FROM public.users u WHERE u.id = auth.uid()::text
           )
         )
         WITH CHECK (
           workspace_id IN (
             SELECT u.family_id FROM public.users u WHERE u.id = auth.uid()::text
           )
         )',
      tbl, tbl
    );
  END LOOP;
END $$;

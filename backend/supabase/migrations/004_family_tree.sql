-- Yaadon Ka Safar – Feature 04: Family Tree
-- Run inside Supabase SQL Editor (PostgreSQL).
-- Preserves existing records and ensures connected memories & photos are NEVER auto-deleted when removing a member.

-- 1. Extend existing family_members table with optional heritage fields
ALTER TABLE public.family_members ADD COLUMN IF NOT EXISTS user_id VARCHAR(36) REFERENCES public.users(id) ON DELETE SET NULL;
ALTER TABLE public.family_members ADD COLUMN IF NOT EXISTS generation_level INTEGER CHECK (generation_level IS NULL OR generation_level >= 1);
ALTER TABLE public.family_members ADD COLUMN IF NOT EXISTS gender VARCHAR(32);
ALTER TABLE public.family_members ADD COLUMN IF NOT EXISTS death_date DATE;
ALTER TABLE public.family_members ADD COLUMN IF NOT EXISTS city VARCHAR(120);
ALTER TABLE public.family_members ADD COLUMN IF NOT EXISTS photo_storage_path VARCHAR(500);
ALTER TABLE public.family_members ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_family_members_family_id ON public.family_members(family_id);
CREATE INDEX IF NOT EXISTS idx_family_members_user_id ON public.family_members(user_id);

-- 2. Extend existing family_relationships table & constrain valid relationship types
ALTER TABLE public.family_relationships ADD COLUMN IF NOT EXISTS user_id VARCHAR(36) REFERENCES public.users(id) ON DELETE SET NULL;
ALTER TABLE public.family_relationships ADD COLUMN IF NOT EXISTS notes VARCHAR(240);
ALTER TABLE public.family_relationships ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ck_family_relationships_not_self'
  ) THEN
    ALTER TABLE public.family_relationships
      ADD CONSTRAINT ck_family_relationships_not_self CHECK (from_member_id <> to_member_id);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ck_family_relationships_valid_type'
  ) THEN
    ALTER TABLE public.family_relationships
      ADD CONSTRAINT ck_family_relationships_valid_type
      CHECK (relationship_type IN ('parent', 'child', 'spouse', 'sibling', 'grandparent', 'grandchild'));
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_family_relationships_edge
  ON public.family_relationships(family_id, from_member_id, to_member_id, relationship_type);

-- Ensure deleting a family member sets linked memories/photos to NULL instead of cascading deletion
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'memories') THEN
    ALTER TABLE public.memories
      DROP CONSTRAINT IF EXISTS memories_family_member_id_fkey;
    ALTER TABLE public.memories
      ADD CONSTRAINT memories_family_member_id_fkey
      FOREIGN KEY (family_member_id) REFERENCES public.family_members(id) ON DELETE SET NULL;
  END IF;
END $$;

-- 3. family_member_photos
CREATE TABLE IF NOT EXISTS public.family_member_photos (
    id               VARCHAR(36) PRIMARY KEY,
    workspace_id     VARCHAR(36) NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
    user_id          VARCHAR(36) REFERENCES public.users(id) ON DELETE SET NULL,
    family_member_id VARCHAR(36) NOT NULL REFERENCES public.family_members(id) ON DELETE CASCADE,
    photo_id         VARCHAR(36) REFERENCES public.family_photos(id) ON DELETE SET NULL,
    storage_path     VARCHAR(500),
    photo_url        VARCHAR(500),
    is_primary       BOOLEAN NOT NULL DEFAULT TRUE,
    caption          VARCHAR(200),
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_family_member_photos_member_id ON public.family_member_photos(family_member_id);
CREATE INDEX IF NOT EXISTS idx_family_member_photos_workspace_id ON public.family_member_photos(workspace_id);

-- 4. family_member_biographies
CREATE TABLE IF NOT EXISTS public.family_member_biographies (
    id                  VARCHAR(36) PRIMARY KEY,
    workspace_id        VARCHAR(36) NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
    user_id             VARCHAR(36) REFERENCES public.users(id) ON DELETE SET NULL,
    family_member_id    VARCHAR(36) NOT NULL REFERENCES public.family_members(id) ON DELETE CASCADE,
    biography_text      TEXT NOT NULL CHECK (char_length(trim(biography_text)) >= 1),
    language            VARCHAR(24) NOT NULL DEFAULT 'en-IN',
    translated_text     TEXT,
    translated_language VARCHAR(24),
    source              VARCHAR(32) NOT NULL DEFAULT 'manual'
                        CHECK (source IN ('manual', 'sarvam_105b')),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_family_member_bios_member_id ON public.family_member_biographies(family_member_id);
CREATE INDEX IF NOT EXISTS idx_family_member_bios_workspace_id ON public.family_member_biographies(workspace_id);

-- 5. Row Level Security (RLS)
ALTER TABLE public.family_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.family_relationships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.family_member_photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.family_member_biographies ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'workspace_all_family_members') THEN
    CREATE POLICY "workspace_all_family_members"
      ON public.family_members FOR ALL
      USING (family_id IN (SELECT family_id FROM public.users WHERE id = auth.uid()::text))
      WITH CHECK (family_id IN (SELECT family_id FROM public.users WHERE id = auth.uid()::text));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'workspace_all_family_relationships') THEN
    CREATE POLICY "workspace_all_family_relationships"
      ON public.family_relationships FOR ALL
      USING (family_id IN (SELECT family_id FROM public.users WHERE id = auth.uid()::text))
      WITH CHECK (family_id IN (SELECT family_id FROM public.users WHERE id = auth.uid()::text));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'workspace_all_family_member_photos') THEN
    CREATE POLICY "workspace_all_family_member_photos"
      ON public.family_member_photos FOR ALL
      USING (workspace_id IN (SELECT family_id FROM public.users WHERE id = auth.uid()::text))
      WITH CHECK (workspace_id IN (SELECT family_id FROM public.users WHERE id = auth.uid()::text));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'workspace_all_family_member_biographies') THEN
    CREATE POLICY "workspace_all_family_member_biographies"
      ON public.family_member_biographies FOR ALL
      USING (workspace_id IN (SELECT family_id FROM public.users WHERE id = auth.uid()::text))
      WITH CHECK (workspace_id IN (SELECT family_id FROM public.users WHERE id = auth.uid()::text));
  END IF;
END $$;

-- Yaadon Ka Safar – Feature 03: Family Photo Gallery
-- Run this migration inside Supabase SQL Editor (PostgreSQL).
-- Matches SQLAlchemy models in backend/app/models/photos.py

-- 1. family_photos
CREATE TABLE IF NOT EXISTS public.family_photos (
    id                    VARCHAR(36) PRIMARY KEY,
    workspace_id          VARCHAR(36) NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
    user_id               VARCHAR(36) REFERENCES public.users(id) ON DELETE SET NULL,
    title                 VARCHAR(180) NOT NULL CHECK (char_length(trim(title)) >= 1),
    description           TEXT,
    caption               TEXT,
    item_type             VARCHAR(24) NOT NULL DEFAULT 'photo' CHECK (item_type IN ('photo', 'document')),
    category              VARCHAR(80),
    generation            VARCHAR(60),
    life_chapter          VARCHAR(60),
    event_name            VARCHAR(120),
    event_date            DATE,
    year                  INTEGER CHECK (year IS NULL OR (year >= 1850 AND year <= 2100)),
    location              VARCHAR(160),
    city                  VARCHAR(120),
    tags_json             TEXT NOT NULL DEFAULT '[]',
    people_names_json     TEXT NOT NULL DEFAULT '[]',
    storage_bucket        VARCHAR(100) NOT NULL DEFAULT 'family-memories',
    storage_path          VARCHAR(500) NOT NULL,
    restored_storage_path VARCHAR(500),
    original_filename     VARCHAR(255),
    mime_type             VARCHAR(80),
    file_size             INTEGER NOT NULL DEFAULT 0 CHECK (file_size >= 0),
    file_hash             VARCHAR(64),
    extracted_text        TEXT,
    translated_text       TEXT,
    translated_language   VARCHAR(24),
    voice_description     TEXT,
    is_favorite           BOOLEAN NOT NULL DEFAULT FALSE,
    is_capsule            BOOLEAN NOT NULL DEFAULT FALSE,
    unlock_date           DATE,
    dedicated_to          VARCHAR(140),
    capsule_message       TEXT,
    created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_family_photos_workspace_id ON public.family_photos(workspace_id);
CREATE INDEX IF NOT EXISTS idx_family_photos_user_id ON public.family_photos(user_id);
CREATE INDEX IF NOT EXISTS idx_family_photos_event_date ON public.family_photos(event_date);
CREATE INDEX IF NOT EXISTS idx_family_photos_year ON public.family_photos(year);
CREATE INDEX IF NOT EXISTS idx_family_photos_city ON public.family_photos(city);
CREATE INDEX IF NOT EXISTS idx_family_photos_category ON public.family_photos(category);
CREATE INDEX IF NOT EXISTS idx_family_photos_is_favorite ON public.family_photos(is_favorite);
CREATE INDEX IF NOT EXISTS idx_family_photos_file_hash ON public.family_photos(file_hash);
CREATE INDEX IF NOT EXISTS idx_family_photos_created_at ON public.family_photos(created_at DESC);

-- 2. photo_albums
CREATE TABLE IF NOT EXISTS public.photo_albums (
    id             VARCHAR(36) PRIMARY KEY,
    workspace_id   VARCHAR(36) NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
    user_id        VARCHAR(36) REFERENCES public.users(id) ON DELETE SET NULL,
    name           VARCHAR(120) NOT NULL CHECK (char_length(trim(name)) >= 2),
    description    TEXT,
    category       VARCHAR(60),
    cover_photo_id VARCHAR(36) REFERENCES public.family_photos(id) ON DELETE SET NULL,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_photo_albums_workspace_id ON public.photo_albums(workspace_id);

-- 3. album_photos (many-to-many join)
CREATE TABLE IF NOT EXISTS public.album_photos (
    id           VARCHAR(36) PRIMARY KEY,
    workspace_id VARCHAR(36) NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
    user_id      VARCHAR(36) REFERENCES public.users(id) ON DELETE SET NULL,
    album_id     VARCHAR(36) NOT NULL REFERENCES public.photo_albums(id) ON DELETE CASCADE,
    photo_id     VARCHAR(36) NOT NULL REFERENCES public.family_photos(id) ON DELETE CASCADE,
    added_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_album_photos_pair UNIQUE (album_id, photo_id)
);

CREATE INDEX IF NOT EXISTS idx_album_photos_album_id ON public.album_photos(album_id);
CREATE INDEX IF NOT EXISTS idx_album_photos_photo_id ON public.album_photos(photo_id);
CREATE INDEX IF NOT EXISTS idx_album_photos_workspace_id ON public.album_photos(workspace_id);

-- 4. photo_family_members (manual user-tagged family members in photos)
CREATE TABLE IF NOT EXISTS public.photo_family_members (
    id               VARCHAR(36) PRIMARY KEY,
    workspace_id     VARCHAR(36) NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
    user_id          VARCHAR(36) REFERENCES public.users(id) ON DELETE SET NULL,
    photo_id         VARCHAR(36) NOT NULL REFERENCES public.family_photos(id) ON DELETE CASCADE,
    family_member_id VARCHAR(36) NOT NULL REFERENCES public.family_members(id) ON DELETE CASCADE,
    note             VARCHAR(200),
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_photo_family_member_pair UNIQUE (photo_id, family_member_id)
);

CREATE INDEX IF NOT EXISTS idx_photo_family_members_photo_id ON public.photo_family_members(photo_id);
CREATE INDEX IF NOT EXISTS idx_photo_family_members_member_id ON public.photo_family_members(family_member_id);
CREATE INDEX IF NOT EXISTS idx_photo_family_members_workspace_id ON public.photo_family_members(workspace_id);

-- 5. photo_stories (written stories & links to recorded family memories)
CREATE TABLE IF NOT EXISTS public.photo_stories (
    id                  VARCHAR(36) PRIMARY KEY,
    workspace_id        VARCHAR(36) NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
    user_id             VARCHAR(36) REFERENCES public.users(id) ON DELETE SET NULL,
    photo_id            VARCHAR(36) NOT NULL REFERENCES public.family_photos(id) ON DELETE CASCADE,
    memory_id           VARCHAR(36) REFERENCES public.memories(id) ON DELETE SET NULL,
    title               VARCHAR(180),
    story_text          TEXT NOT NULL CHECK (char_length(trim(story_text)) >= 1),
    language            VARCHAR(24) NOT NULL DEFAULT 'en-IN',
    translated_text     TEXT,
    translated_language VARCHAR(24),
    source              VARCHAR(32) NOT NULL DEFAULT 'manual'
                        CHECK (source IN ('manual', 'sarvam_105b', 'doc_ai', 'linked_memory')),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_photo_stories_photo_id ON public.photo_stories(photo_id);
CREATE INDEX IF NOT EXISTS idx_photo_stories_memory_id ON public.photo_stories(memory_id);
CREATE INDEX IF NOT EXISTS idx_photo_stories_workspace_id ON public.photo_stories(workspace_id);

-- Row Level Security (RLS)
-- Assumes auth.uid() matches public.users.id when accessed via Supabase JWT,
-- while FastAPI using the service_role key enforces workspace_id checks in Python.
ALTER TABLE public.family_photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.photo_albums ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.album_photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.photo_family_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.photo_stories ENABLE ROW LEVEL SECURITY;

-- Helper policy condition: member belongs to same family workspace
CREATE POLICY "workspace_select_family_photos"
    ON public.family_photos FOR SELECT
    USING (workspace_id IN (SELECT family_id FROM public.users WHERE id = auth.uid()::text));

CREATE POLICY "workspace_insert_family_photos"
    ON public.family_photos FOR INSERT
    WITH CHECK (workspace_id IN (SELECT family_id FROM public.users WHERE id = auth.uid()::text));

CREATE POLICY "workspace_update_family_photos"
    ON public.family_photos FOR UPDATE
    USING (workspace_id IN (SELECT family_id FROM public.users WHERE id = auth.uid()::text))
    WITH CHECK (workspace_id IN (SELECT family_id FROM public.users WHERE id = auth.uid()::text));

CREATE POLICY "workspace_delete_family_photos"
    ON public.family_photos FOR DELETE
    USING (workspace_id IN (SELECT family_id FROM public.users WHERE id = auth.uid()::text));

CREATE POLICY "workspace_all_photo_albums"
    ON public.photo_albums FOR ALL
    USING (workspace_id IN (SELECT family_id FROM public.users WHERE id = auth.uid()::text))
    WITH CHECK (workspace_id IN (SELECT family_id FROM public.users WHERE id = auth.uid()::text));

CREATE POLICY "workspace_all_album_photos"
    ON public.album_photos FOR ALL
    USING (workspace_id IN (SELECT family_id FROM public.users WHERE id = auth.uid()::text))
    WITH CHECK (workspace_id IN (SELECT family_id FROM public.users WHERE id = auth.uid()::text));

CREATE POLICY "workspace_all_photo_family_members"
    ON public.photo_family_members FOR ALL
    USING (workspace_id IN (SELECT family_id FROM public.users WHERE id = auth.uid()::text))
    WITH CHECK (workspace_id IN (SELECT family_id FROM public.users WHERE id = auth.uid()::text));

CREATE POLICY "workspace_all_photo_stories"
    ON public.photo_stories FOR ALL
    USING (workspace_id IN (SELECT family_id FROM public.users WHERE id = auth.uid()::text))
    WITH CHECK (workspace_id IN (SELECT family_id FROM public.users WHERE id = auth.uid()::text));

-- Storage Bucket Setup Note (run in Supabase Dashboard if not already created):
-- Bucket name: family-memories (Private recommended; signed URLs generated by FastAPI)
-- Folder layout: {workspace_id}/gallery/{uuid}.{ext}

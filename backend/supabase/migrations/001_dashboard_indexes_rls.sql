-- Feature 01: Family Dashboard — Indexes & RLS verification on EXISTING tables only.
-- Reuses family_members, memories, family_photos, family_events, family_relationships, and family_reminders.
-- Does NOT create any duplicate dashboard tables. Safe and idempotent to run repeatedly.

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'family_members') THEN
    CREATE INDEX IF NOT EXISTS idx_dashboard_family_members_family_created
      ON public.family_members (family_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_dashboard_family_members_birth_date
      ON public.family_members (family_id, birth_date)
      WHERE birth_date IS NOT NULL;
    ALTER TABLE public.family_members ENABLE ROW LEVEL SECURITY;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'family_relationships') THEN
    CREATE INDEX IF NOT EXISTS idx_dashboard_relationships_family
      ON public.family_relationships (family_id);
    ALTER TABLE public.family_relationships ENABLE ROW LEVEL SECURITY;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'memories') THEN
    CREATE INDEX IF NOT EXISTS idx_dashboard_memories_family_created
      ON public.memories (family_id, created_at DESC);
    ALTER TABLE public.memories ENABLE ROW LEVEL SECURITY;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'family_photos') THEN
    CREATE INDEX IF NOT EXISTS idx_dashboard_photos_workspace_created
      ON public.family_photos (workspace_id, created_at DESC);
    ALTER TABLE public.family_photos ENABLE ROW LEVEL SECURITY;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'family_events') THEN
    CREATE INDEX IF NOT EXISTS idx_dashboard_events_workspace_date
      ON public.family_events (workspace_id, event_date ASC);
    CREATE INDEX IF NOT EXISTS idx_dashboard_events_workspace_created
      ON public.family_events (workspace_id, created_at DESC);
    ALTER TABLE public.family_events ENABLE ROW LEVEL SECURITY;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'gallery_items') THEN
    CREATE INDEX IF NOT EXISTS idx_dashboard_gallery_items_family_created
      ON public.gallery_items (family_id, created_at DESC);
    ALTER TABLE public.gallery_items ENABLE ROW LEVEL SECURITY;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'family_reminders') THEN
    CREATE INDEX IF NOT EXISTS idx_dashboard_reminders_family_date
      ON public.family_reminders (family_id, reminder_date ASC)
      WHERE is_completed = FALSE;
    ALTER TABLE public.family_reminders ENABLE ROW LEVEL SECURITY;
  END IF;
END $$;

-- Ensure workspace isolation policies exist on shared tables queried by the dashboard.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'family_reminders') THEN
    DROP POLICY IF EXISTS family_reminders_workspace_all ON public.family_reminders;
    CREATE POLICY family_reminders_workspace_all ON public.family_reminders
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
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'gallery_items') THEN
    DROP POLICY IF EXISTS gallery_items_workspace_all ON public.gallery_items;
    CREATE POLICY gallery_items_workspace_all ON public.gallery_items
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
  END IF;
END $$;

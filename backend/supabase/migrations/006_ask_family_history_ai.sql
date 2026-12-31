-- Feature 06: Ask Family History AI Schema, pgvector & Supabase Row Level Security
-- Safe to run on top of migrations 001..005.

-- Enable pgvector extension for semantic similarity search in Supabase PostgreSQL
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS public.ai_conversations (
  id VARCHAR(36) PRIMARY KEY,
  workspace_id VARCHAR(36) NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  user_id VARCHAR(36) REFERENCES public.users(id) ON DELETE SET NULL,
  family_member_id VARCHAR(36) REFERENCES public.family_members(id) ON DELETE SET NULL,
  title VARCHAR(180) NOT NULL DEFAULT 'New Family History Chat',
  language_code VARCHAR(24) NOT NULL DEFAULT 'en-IN',
  message_count INTEGER NOT NULL DEFAULT 0 CHECK (message_count >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_conversations_workspace_updated
  ON public.ai_conversations (workspace_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_conversations_user
  ON public.ai_conversations (user_id);

CREATE TABLE IF NOT EXISTS public.ai_messages (
  id VARCHAR(36) PRIMARY KEY,
  workspace_id VARCHAR(36) NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  user_id VARCHAR(36) REFERENCES public.users(id) ON DELETE SET NULL,
  conversation_id VARCHAR(36) NOT NULL REFERENCES public.ai_conversations(id) ON DELETE CASCADE,
  role VARCHAR(20) NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL,
  language_code VARCHAR(24) NOT NULL DEFAULT 'en-IN',
  translated_content TEXT,
  translated_language VARCHAR(24),
  intent VARCHAR(64),
  grounded BOOLEAN NOT NULL DEFAULT FALSE,
  model_name VARCHAR(80),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_messages_conversation_created
  ON public.ai_messages (conversation_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_ai_messages_workspace
  ON public.ai_messages (workspace_id);

CREATE TABLE IF NOT EXISTS public.family_knowledge_base (
  id VARCHAR(36) PRIMARY KEY,
  workspace_id VARCHAR(36) NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  user_id VARCHAR(36) REFERENCES public.users(id) ON DELETE SET NULL,
  source_type VARCHAR(32) NOT NULL CHECK (
    source_type IN (
      'memory', 'transcript', 'summary', 'photo',
      'member', 'relationship', 'event', 'document'
    )
  ),
  source_id VARCHAR(80) NOT NULL,
  title VARCHAR(240) NOT NULL,
  content TEXT NOT NULL,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  event_year INTEGER CHECK (event_year IS NULL OR (event_year >= 1700 AND event_year <= 2100)),
  language_code VARCHAR(24),
  content_hash VARCHAR(64) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_family_kb_workspace_source UNIQUE (workspace_id, source_type, source_id)
);

CREATE INDEX IF NOT EXISTS idx_family_kb_workspace_type
  ON public.family_knowledge_base (workspace_id, source_type);
CREATE INDEX IF NOT EXISTS idx_family_kb_workspace_year
  ON public.family_knowledge_base (workspace_id, event_year);
CREATE INDEX IF NOT EXISTS idx_family_kb_content_hash
  ON public.family_knowledge_base (content_hash);

CREATE TABLE IF NOT EXISTS public.family_embeddings (
  id VARCHAR(36) PRIMARY KEY,
  workspace_id VARCHAR(36) NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  user_id VARCHAR(36) REFERENCES public.users(id) ON DELETE SET NULL,
  knowledge_id VARCHAR(36) NOT NULL REFERENCES public.family_knowledge_base(id) ON DELETE CASCADE,
  embedding_model VARCHAR(80) NOT NULL DEFAULT 'multilingual-ngram-v1',
  dimensions INTEGER NOT NULL DEFAULT 256,
  vector_json TEXT NOT NULL,
  -- Optional native pgvector column synchronized for SQL cosine-distance queries
  embedding_vec vector(256),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_family_embeddings_knowledge UNIQUE (knowledge_id)
);

CREATE INDEX IF NOT EXISTS idx_family_embeddings_workspace
  ON public.family_embeddings (workspace_id);
CREATE INDEX IF NOT EXISTS idx_family_embeddings_vec_cosine
  ON public.family_embeddings USING hnsw (embedding_vec vector_cosine_ops);

CREATE TABLE IF NOT EXISTS public.ai_answer_sources (
  id VARCHAR(36) PRIMARY KEY,
  workspace_id VARCHAR(36) NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  user_id VARCHAR(36) REFERENCES public.users(id) ON DELETE SET NULL,
  message_id VARCHAR(36) NOT NULL REFERENCES public.ai_messages(id) ON DELETE CASCADE,
  knowledge_id VARCHAR(36) REFERENCES public.family_knowledge_base(id) ON DELETE SET NULL,
  source_type VARCHAR(32) NOT NULL,
  source_id VARCHAR(80) NOT NULL,
  title VARCHAR(240) NOT NULL,
  excerpt TEXT,
  relevance_score DOUBLE PRECISION NOT NULL DEFAULT 0.0,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_answer_sources_message
  ON public.ai_answer_sources (message_id);
CREATE INDEX IF NOT EXISTS idx_ai_answer_sources_workspace
  ON public.ai_answer_sources (workspace_id, source_type);

-- Row Level Security (RLS)
ALTER TABLE public.ai_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.family_knowledge_base ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.family_embeddings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_answer_sources ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'ai_conversations',
    'ai_messages',
    'family_knowledge_base',
    'family_embeddings',
    'ai_answer_sources'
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

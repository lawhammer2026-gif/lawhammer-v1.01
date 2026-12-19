-- LAW HAMMER Bilingual Legal Platform, Legal Terminology Glossary, Translation Workflow & Team Photo Matcher
-- Migration 005 (PostgreSQL / Supabase)

DO $$ BEGIN
  CREATE TYPE translation_status AS ENUM (
    'not_created',
    'draft',
    'ai_translated',
    'under_review',
    'approved',
    'published',
    'needs_update'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE photo_match_status AS ENUM (
    'matched',
    'pending_confirmation',
    'no_matching_member',
    'duplicate_image',
    'invalid_file'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 1. Team Members Bilingual & Photo Approval Columns
ALTER TABLE public.team_members
  ADD COLUMN IF NOT EXISTS full_name_en TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS job_title_en TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS qualifications_en JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS specializations_en JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS bio_en TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS achievements_summary_en JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS specialization_pending BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS photo_approved BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS photo_status TEXT NOT NULL DEFAULT 'approved',
  ADD COLUMN IF NOT EXISTS pending_photo_url TEXT,
  ADD COLUMN IF NOT EXISTS translation_status TEXT NOT NULL DEFAULT 'not_created',
  ADD COLUMN IF NOT EXISTS source_hash TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS en_published BOOLEAN NOT NULL DEFAULT FALSE;

-- 2. Services Bilingual Columns
ALTER TABLE public.services
  ADD COLUMN IF NOT EXISTS title_en TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS short_description_en TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS detailed_description_en TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS bullet_points_en JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS legal_specialty_en TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS faqs_en JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS allowed_lawsuit_types_en JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS seo_title_en TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS seo_description_en TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS translation_status TEXT NOT NULL DEFAULT 'not_created',
  ADD COLUMN IF NOT EXISTS source_hash TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS en_published BOOLEAN NOT NULL DEFAULT FALSE;

-- 3. Editorial Tables Bilingual Columns
ALTER TABLE public.legal_articles
  ADD COLUMN IF NOT EXISTS title_en TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS summary_en TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS content_en TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS specialty_en TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS keywords_en JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS translation_status TEXT NOT NULL DEFAULT 'not_created',
  ADD COLUMN IF NOT EXISTS source_hash TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS en_published BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS en_reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS en_approved_at TIMESTAMPTZ;

ALTER TABLE public.legal_research
  ADD COLUMN IF NOT EXISTS title_en TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS abstract_en TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS content_en TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS specialty_en TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS source_info_en TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS keywords_en JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS translation_status TEXT NOT NULL DEFAULT 'not_created',
  ADD COLUMN IF NOT EXISTS source_hash TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS en_published BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS en_reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS en_approved_at TIMESTAMPTZ;

ALTER TABLE public.legal_reports
  ADD COLUMN IF NOT EXISTS title_en TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS summary_en TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS content_en TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS specialty_en TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS translation_status TEXT NOT NULL DEFAULT 'not_created',
  ADD COLUMN IF NOT EXISTS source_hash TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS en_published BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS en_reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS en_approved_at TIMESTAMPTZ;

-- 4. Achievements, Cases, Library, CMS Bilingual Columns
ALTER TABLE public.achievements
  ADD COLUMN IF NOT EXISTS title_en TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS description_en TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS translation_status TEXT NOT NULL DEFAULT 'not_created',
  ADD COLUMN IF NOT EXISTS source_hash TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS en_published BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.legal_cases
  ADD COLUMN IF NOT EXISTS title_en TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS category_en TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS short_description_en TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS legal_issue_en TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS legal_handling_en TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS published_outcome_en TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS translation_status TEXT NOT NULL DEFAULT 'not_created',
  ADD COLUMN IF NOT EXISTS source_hash TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS en_published BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.library_categories
  ADD COLUMN IF NOT EXISTS name_en TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS description_en TEXT DEFAULT '';

ALTER TABLE public.legal_library
  ADD COLUMN IF NOT EXISTS title_en TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS description_en TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS document_type_en TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS specialty_en TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS source_info_en TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS keywords_en JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS translation_status TEXT NOT NULL DEFAULT 'not_created',
  ADD COLUMN IF NOT EXISTS source_hash TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS en_published BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.site_sections
  ADD COLUMN IF NOT EXISTS title_en TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS subtitle_en TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS body_en TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS config_json_en JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS translation_status TEXT NOT NULL DEFAULT 'not_created',
  ADD COLUMN IF NOT EXISTS source_hash TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS en_published BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.navigation_items
  ADD COLUMN IF NOT EXISTS label_en TEXT DEFAULT '';

ALTER TABLE public.faqs
  ADD COLUMN IF NOT EXISTS question_en TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS answer_en TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS translation_status TEXT NOT NULL DEFAULT 'not_created',
  ADD COLUMN IF NOT EXISTS en_published BOOLEAN NOT NULL DEFAULT FALSE;

-- 5. Legal Terminology Glossary Table
CREATE TABLE IF NOT EXISTS public.legal_glossary (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  term_ar TEXT NOT NULL,
  term_en TEXT NOT NULL,
  explanation_ar TEXT DEFAULT '',
  explanation_en TEXT DEFAULT '',
  category TEXT NOT NULL,
  usage_notes TEXT DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Translation History & Audit Trail
CREATE TABLE IF NOT EXISTS public.translation_history (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  entity_type TEXT NOT NULL,
  entity_id UUID NOT NULL,
  action TEXT NOT NULL,
  previous_status TEXT,
  new_status TEXT NOT NULL,
  ai_model TEXT,
  actor_profile_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_username TEXT,
  notes TEXT,
  snapshot_en JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Team Photo Staged Uploads & Director Confirmation Table
CREATE TABLE IF NOT EXISTS public.team_photo_uploads (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  original_filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  sha256_hash TEXT NOT NULL,
  staged_path TEXT NOT NULL,
  public_url TEXT,
  match_status photo_match_status NOT NULL,
  suggested_member_id UUID REFERENCES public.team_members(id) ON DELETE SET NULL,
  confirmed_member_id UUID REFERENCES public.team_members(id) ON DELETE SET NULL,
  confirmed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  confirmed_at TIMESTAMPTZ,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enable RLS across new tables
ALTER TABLE public.legal_glossary ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.translation_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_photo_uploads ENABLE ROW LEVEL SECURITY;

CREATE POLICY "admin_editor_read_glossary" ON public.legal_glossary
  FOR SELECT USING (public.get_my_role() IN ('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'LAWYER', 'EDITOR'));

CREATE POLICY "admin_manage_glossary" ON public.legal_glossary
  FOR ALL USING (public.get_my_role() IN ('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'EDITOR'))
  WITH CHECK (public.get_my_role() IN ('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'EDITOR'));

CREATE POLICY "admin_read_translation_history" ON public.translation_history
  FOR SELECT USING (public.get_my_role() IN ('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'EDITOR'));

CREATE POLICY "admin_insert_translation_history" ON public.translation_history
  FOR INSERT WITH CHECK (public.get_my_role() IN ('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'EDITOR'));

CREATE POLICY "admin_manage_team_photo_uploads" ON public.team_photo_uploads
  FOR ALL USING (public.get_my_role() IN ('SUPER_ADMIN', 'DIRECTOR', 'ADMIN'))
  WITH CHECK (public.get_my_role() IN ('SUPER_ADMIN', 'DIRECTOR', 'ADMIN'));

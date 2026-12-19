-- LAW HAMMER Legal Platform — Strict Row Level Security (RLS) Policies
-- Ensures public content is readable safely while client bookings, analytics, and audit logs are strictly protected.

-- Helper function to retrieve current user's role from user_roles
CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS app_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT ur.role
  FROM public.user_roles ur
  JOIN public.profiles p ON p.id = ur.profile_id
  WHERE p.auth_user_id = auth.uid()
    AND p.is_active = TRUE
    AND p.deleted_at IS NULL
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.get_my_profile_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id FROM public.profiles
  WHERE auth_user_id = auth.uid() AND is_active = TRUE AND deleted_at IS NULL
  LIMIT 1;
$$;

-- Enable RLS across ALL 28 tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consultation_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.request_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.legal_articles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.legal_research ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.legal_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.library_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.legal_library ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.achievements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.legal_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media_library ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.navigation_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.faqs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.visitor_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.visitor_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consent_records ENABLE ROW LEVEL SECURITY;

-- 1. Profiles & RBAC (No cross-user reading; SUPER_ADMIN only for role mutation)
CREATE POLICY "profiles_read_own_or_admin" ON public.profiles
  FOR SELECT USING (
    id = public.get_my_profile_id()
    OR public.get_my_role() IN ('SUPER_ADMIN', 'DIRECTOR', 'ADMIN')
  );

CREATE POLICY "profiles_update_own_limited" ON public.profiles
  FOR UPDATE USING (id = public.get_my_profile_id())
  WITH CHECK (id = public.get_my_profile_id());

CREATE POLICY "profiles_superadmin_all" ON public.profiles
  FOR ALL USING (public.get_my_role() = 'SUPER_ADMIN');

-- Enforce SUPER_ADMIN exclusivity: never allow granting SUPER_ADMIN via API/UI
CREATE POLICY "user_roles_read_admin" ON public.user_roles
  FOR SELECT USING (
    profile_id = public.get_my_profile_id()
    OR public.get_my_role() IN ('SUPER_ADMIN', 'DIRECTOR', 'ADMIN')
  );

CREATE POLICY "user_roles_manage_superadmin_no_escalation" ON public.user_roles
  FOR ALL USING (public.get_my_role() = 'SUPER_ADMIN')
  WITH CHECK (public.get_my_role() = 'SUPER_ADMIN' AND role <> 'SUPER_ADMIN');

-- 2. Public Published Content Policies
CREATE POLICY "public_read_team" ON public.team_members
  FOR SELECT USING (is_published = TRUE AND deleted_at IS NULL);
CREATE POLICY "admin_manage_team" ON public.team_members
  FOR ALL USING (public.get_my_role() IN ('SUPER_ADMIN', 'DIRECTOR', 'ADMIN'));

CREATE POLICY "public_read_service_cats" ON public.service_categories
  FOR SELECT USING (is_published = TRUE AND deleted_at IS NULL);
CREATE POLICY "admin_manage_service_cats" ON public.service_categories
  FOR ALL USING (public.get_my_role() IN ('SUPER_ADMIN', 'DIRECTOR', 'ADMIN'));

CREATE POLICY "public_read_services" ON public.services
  FOR SELECT USING (is_published = TRUE AND deleted_at IS NULL);
CREATE POLICY "admin_manage_services" ON public.services
  FOR ALL USING (public.get_my_role() IN ('SUPER_ADMIN', 'DIRECTOR', 'ADMIN'));

-- 3. Client Consultation & Booking Confidentiality (Strictly invisible to public & non-authorized staff)
CREATE POLICY "public_insert_consultation" ON public.consultation_requests
  FOR INSERT WITH CHECK (confidentiality_acknowledged = TRUE);
CREATE POLICY "admin_manage_consultation" ON public.consultation_requests
  FOR ALL USING (public.get_my_role() IN ('SUPER_ADMIN', 'DIRECTOR', 'ADMIN'));

CREATE POLICY "public_insert_booking" ON public.bookings
  FOR INSERT WITH CHECK (confidentiality_acknowledged = TRUE);
CREATE POLICY "admin_manage_booking" ON public.bookings
  FOR ALL USING (public.get_my_role() IN ('SUPER_ADMIN', 'DIRECTOR', 'ADMIN'));

CREATE POLICY "admin_read_attachments" ON public.request_attachments
  FOR SELECT USING (public.get_my_role() IN ('SUPER_ADMIN', 'DIRECTOR', 'ADMIN'));

-- 4. Editorial Content Workflow (Draft -> Pending Review -> Approved -> Published)
-- Team members see only their own drafts; public sees only published; Admin/Director approves/publishes.
CREATE POLICY "articles_select_policy" ON public.legal_articles
  FOR SELECT USING (
    (workflow_status = 'published' AND deleted_at IS NULL)
    OR created_by = public.get_my_profile_id()
    OR public.get_my_role() IN ('SUPER_ADMIN', 'DIRECTOR', 'ADMIN')
  );
CREATE POLICY "articles_insert_team" ON public.legal_articles
  FOR INSERT WITH CHECK (
    public.get_my_role() IN ('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'LAWYER', 'EDITOR')
    AND created_by = public.get_my_profile_id()
  );
CREATE POLICY "articles_update_owner_or_admin" ON public.legal_articles
  FOR UPDATE USING (
    (created_by = public.get_my_profile_id() AND workflow_status IN ('draft', 'pending_review'))
    OR public.get_my_role() IN ('SUPER_ADMIN', 'DIRECTOR', 'ADMIN')
  );

CREATE POLICY "research_select_policy" ON public.legal_research
  FOR SELECT USING (
    (workflow_status = 'published' AND deleted_at IS NULL)
    OR created_by = public.get_my_profile_id()
    OR public.get_my_role() IN ('SUPER_ADMIN', 'DIRECTOR', 'ADMIN')
  );
CREATE POLICY "research_insert_team" ON public.legal_research
  FOR INSERT WITH CHECK (
    public.get_my_role() IN ('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'LAWYER', 'EDITOR')
    AND created_by = public.get_my_profile_id()
  );
CREATE POLICY "research_update_owner_or_admin" ON public.legal_research
  FOR UPDATE USING (
    (created_by = public.get_my_profile_id() AND workflow_status IN ('draft', 'pending_review'))
    OR public.get_my_role() IN ('SUPER_ADMIN', 'DIRECTOR', 'ADMIN')
  );

CREATE POLICY "reports_select_policy" ON public.legal_reports
  FOR SELECT USING (
    (workflow_status = 'published' AND deleted_at IS NULL)
    OR created_by = public.get_my_profile_id()
    OR public.get_my_role() IN ('SUPER_ADMIN', 'DIRECTOR', 'ADMIN')
  );
CREATE POLICY "reports_insert_team" ON public.legal_reports
  FOR INSERT WITH CHECK (
    public.get_my_role() IN ('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'LAWYER', 'EDITOR')
    AND created_by = public.get_my_profile_id()
  );
CREATE POLICY "reports_update_owner_or_admin" ON public.legal_reports
  FOR UPDATE USING (
    (created_by = public.get_my_profile_id() AND workflow_status IN ('draft', 'pending_review'))
    OR public.get_my_role() IN ('SUPER_ADMIN', 'DIRECTOR', 'ADMIN')
  );

-- 5. Legal Library, Cases, Achievements, CMS, FAQs
CREATE POLICY "public_read_library_cats" ON public.library_categories FOR SELECT USING (deleted_at IS NULL);
CREATE POLICY "admin_manage_library_cats" ON public.library_categories FOR ALL USING (public.get_my_role() IN ('SUPER_ADMIN', 'DIRECTOR', 'ADMIN'));

CREATE POLICY "public_read_library" ON public.legal_library FOR SELECT USING (is_published = TRUE AND deleted_at IS NULL);
CREATE POLICY "admin_manage_library" ON public.legal_library FOR ALL USING (public.get_my_role() IN ('SUPER_ADMIN', 'DIRECTOR', 'ADMIN'));

CREATE POLICY "public_read_achievements" ON public.achievements FOR SELECT USING (is_published = TRUE AND deleted_at IS NULL);
CREATE POLICY "admin_manage_achievements" ON public.achievements FOR ALL USING (public.get_my_role() IN ('SUPER_ADMIN', 'DIRECTOR', 'ADMIN'));

CREATE POLICY "public_read_cases" ON public.legal_cases FOR SELECT USING (is_published = TRUE AND is_anonymized_verified = TRUE AND deleted_at IS NULL);
CREATE POLICY "admin_manage_cases" ON public.legal_cases FOR ALL USING (public.get_my_role() IN ('SUPER_ADMIN', 'DIRECTOR', 'ADMIN'));

CREATE POLICY "public_read_media" ON public.media_library FOR SELECT USING (is_public = TRUE AND deleted_at IS NULL);
CREATE POLICY "admin_manage_media" ON public.media_library FOR ALL USING (public.get_my_role() IN ('SUPER_ADMIN', 'DIRECTOR', 'ADMIN'));

CREATE POLICY "public_read_cms_pages" ON public.site_pages FOR SELECT USING (is_published = TRUE AND deleted_at IS NULL);
CREATE POLICY "superadmin_manage_cms_pages" ON public.site_pages FOR ALL USING (public.get_my_role() IN ('SUPER_ADMIN', 'DIRECTOR'));

CREATE POLICY "public_read_cms_sections" ON public.site_sections FOR SELECT USING (is_visible = TRUE);
CREATE POLICY "superadmin_manage_cms_sections" ON public.site_sections FOR ALL USING (public.get_my_role() IN ('SUPER_ADMIN', 'DIRECTOR'));

CREATE POLICY "public_read_settings" ON public.site_settings FOR SELECT USING (TRUE);
CREATE POLICY "superadmin_manage_settings" ON public.site_settings FOR ALL USING (public.get_my_role() = 'SUPER_ADMIN');

CREATE POLICY "public_read_nav" ON public.navigation_items FOR SELECT USING (is_visible = TRUE);
CREATE POLICY "superadmin_manage_nav" ON public.navigation_items FOR ALL USING (public.get_my_role() IN ('SUPER_ADMIN', 'DIRECTOR'));

CREATE POLICY "public_read_faqs" ON public.faqs FOR SELECT USING (is_published = TRUE);
CREATE POLICY "admin_manage_faqs" ON public.faqs FOR ALL USING (public.get_my_role() IN ('SUPER_ADMIN', 'DIRECTOR', 'ADMIN'));

-- 6. Audit Logs & Analytics (Never readable or deletable by public or regular team members)
CREATE POLICY "audit_read_superadmin_director" ON public.audit_logs
  FOR SELECT USING (public.get_my_role() IN ('SUPER_ADMIN', 'DIRECTOR'));
-- No DELETE policy on audit_logs -> immutable by design.

CREATE POLICY "analytics_read_admin" ON public.visitor_sessions
  FOR SELECT USING (public.get_my_role() IN ('SUPER_ADMIN', 'DIRECTOR', 'ADMIN'));
CREATE POLICY "analytics_read_events_admin" ON public.visitor_events
  FOR SELECT USING (public.get_my_role() IN ('SUPER_ADMIN', 'DIRECTOR', 'ADMIN'));
CREATE POLICY "consent_insert_public" ON public.consent_records
  FOR INSERT WITH CHECK (TRUE);
CREATE POLICY "consent_read_admin" ON public.consent_records
  FOR SELECT USING (public.get_my_role() IN ('SUPER_ADMIN', 'DIRECTOR'));

CREATE POLICY "notifications_read_own_or_admin" ON public.notifications
  FOR SELECT USING (
    recipient_profile_id = public.get_my_profile_id()
    OR public.get_my_role() IN ('SUPER_ADMIN', 'DIRECTOR', 'ADMIN')
  );

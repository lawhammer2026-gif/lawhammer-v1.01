-- Migration 004: Legal Service Requests v2, Contextual Services, Intro/Hero Media CMS, Email Logs & Lawyer RLS

ALTER TABLE bookings
  ADD COLUMN IF NOT EXISTS service_slug text,
  ADD COLUMN IF NOT EXISTS applicant_type text NOT NULL DEFAULT 'individual',
  ADD COLUMN IF NOT EXISTS applicant_details jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS lawsuit_type text,
  ADD COLUMN IF NOT EXISTS issue_details jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS case_details jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS urgency_level text NOT NULL DEFAULT 'normal',
  ADD COLUMN IF NOT EXISTS urgent_deadline text,
  ADD COLUMN IF NOT EXISTS scheduled_review_at timestamptz,
  ADD COLUMN IF NOT EXISTS follow_up_logs jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE services
  ADD COLUMN IF NOT EXISTS allowed_lawsuit_types jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE site_sections
  ADD COLUMN IF NOT EXISTS mobile_video_url text DEFAULT '';

CREATE TABLE IF NOT EXISTS email_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  related_entity_type text NOT NULL,
  related_entity_id text,
  recipient_email text NOT NULL,
  subject text NOT NULL,
  delivery_status text NOT NULL CHECK (delivery_status IN ('sent', 'logged_pending_smtp', 'failed')),
  provider_message_id text,
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE email_logs ENABLE ROW LEVEL SECURITY;

-- Strict Lawyer Scoping Policy on bookings:
-- Lawyers can view and update ONLY requests assigned to their team_members row.
DROP POLICY IF EXISTS bookings_lawyer_assigned_select ON bookings;
CREATE POLICY bookings_lawyer_assigned_select ON bookings
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM user_roles ur
      WHERE ur.profile_id = auth.uid() AND ur.role IN ('SUPER_ADMIN', 'DIRECTOR', 'ADMIN')
    )
    OR EXISTS (
      SELECT 1 FROM team_members tm
      WHERE tm.id = bookings.assigned_lawyer_id AND tm.profile_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS bookings_lawyer_assigned_update ON bookings;
CREATE POLICY bookings_lawyer_assigned_update ON bookings
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM user_roles ur
      WHERE ur.profile_id = auth.uid() AND ur.role IN ('SUPER_ADMIN', 'DIRECTOR', 'ADMIN')
    )
    OR EXISTS (
      SELECT 1 FROM team_members tm
      WHERE tm.id = bookings.assigned_lawyer_id AND tm.profile_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS email_logs_admin_select ON email_logs;
CREATE POLICY email_logs_admin_select ON email_logs
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM user_roles ur
      WHERE ur.profile_id = auth.uid() AND ur.role IN ('SUPER_ADMIN', 'DIRECTOR', 'ADMIN')
    )
  );

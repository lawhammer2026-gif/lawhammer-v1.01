import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { getSupabaseAdmin } from '../services/supabaseClient';
import {
  CORE_SERVICES_V2,
  LAWSUIT_TYPE_EN_MAP,
  computeSourceHash,
  getLawsuitTypesForService,
} from '../../src/lib/domain';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'lawhammer.db');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function newId(): string {
  return crypto.randomUUID();
}

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS profiles (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      email TEXT,
      phone TEXT,
      password_hash TEXT,
      must_change_password INTEGER NOT NULL DEFAULT 0,
      mfa_enabled INTEGER NOT NULL DEFAULT 0,
      mfa_secret_encrypted TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      can_publish_directly INTEGER NOT NULL DEFAULT 0,
      last_login_at TEXT,
      failed_login_attempts INTEGER NOT NULL DEFAULT 0,
      locked_until TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      created_by TEXT,
      updated_by TEXT,
      deleted_at TEXT
    );

    CREATE TABLE IF NOT EXISTS user_roles (
      id TEXT PRIMARY KEY,
      profile_id TEXT NOT NULL UNIQUE REFERENCES profiles(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK(role IN ('SUPER_ADMIN','DIRECTOR','ADMIN','LAWYER','EDITOR')),
      assigned_by TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_sessions (
      id TEXT PRIMARY KEY,
      profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      ip_address TEXT,
      user_agent TEXT,
      mfa_verified INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT NOT NULL,
      revoked_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS permissions (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      name_ar TEXT NOT NULL,
      module TEXT NOT NULL,
      description TEXT
    );

    CREATE TABLE IF NOT EXISTS role_permissions (
      id TEXT PRIMARY KEY,
      role TEXT NOT NULL,
      permission_id TEXT NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
      UNIQUE(role, permission_id)
    );

    CREATE TABLE IF NOT EXISTS team_members (
      id TEXT PRIMARY KEY,
      profile_id TEXT REFERENCES profiles(id) ON DELETE SET NULL,
      slug TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      job_title TEXT NOT NULL,
      is_director INTEGER NOT NULL DEFAULT 0,
      qualifications TEXT NOT NULL DEFAULT '[]',
      specializations TEXT NOT NULL DEFAULT '[]',
      bio TEXT NOT NULL DEFAULT '',
      achievements_summary TEXT NOT NULL DEFAULT '[]',
      photo_url TEXT,
      social_links TEXT NOT NULL DEFAULT '{}',
      display_order INTEGER NOT NULL DEFAULT 0,
      is_published INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      created_by TEXT,
      updated_by TEXT,
      deleted_at TEXT
    );

    CREATE TABLE IF NOT EXISTS service_categories (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      name_ar TEXT NOT NULL,
      description_ar TEXT,
      icon_name TEXT NOT NULL DEFAULT 'Scale',
      display_order INTEGER NOT NULL DEFAULT 0,
      is_published INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT
    );

    CREATE TABLE IF NOT EXISTS services (
      id TEXT PRIMARY KEY,
      category_id TEXT REFERENCES service_categories(id) ON DELETE SET NULL,
      slug TEXT NOT NULL UNIQUE,
      title_ar TEXT NOT NULL,
      short_description TEXT NOT NULL,
      detailed_description TEXT NOT NULL,
      bullet_points TEXT NOT NULL DEFAULT '[]',
      legal_specialty TEXT NOT NULL,
      cover_image_url TEXT,
      gallery_urls TEXT NOT NULL DEFAULT '[]',
      icon_name TEXT NOT NULL DEFAULT 'Briefcase',
      faqs TEXT NOT NULL DEFAULT '[]',
      seo_title TEXT,
      seo_description TEXT,
      display_order INTEGER NOT NULL DEFAULT 0,
      view_count INTEGER NOT NULL DEFAULT 0,
      is_published INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      created_by TEXT,
      updated_by TEXT,
      deleted_at TEXT
    );

    CREATE TABLE IF NOT EXISTS consultation_requests (
      id TEXT PRIMARY KEY,
      reference_code TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      email TEXT,
      legal_specialty TEXT NOT NULL,
      subject TEXT NOT NULL,
      summary TEXT NOT NULL,
      preferred_contact_method TEXT NOT NULL DEFAULT 'phone',
      status TEXT NOT NULL DEFAULT 'new',
      assigned_to TEXT,
      internal_notes TEXT,
      confidentiality_acknowledged INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT
    );

    CREATE TABLE IF NOT EXISTS bookings (
      id TEXT PRIMARY KEY,
      reference_code TEXT NOT NULL UNIQUE,
      service_id TEXT REFERENCES services(id) ON DELETE SET NULL,
      service_title TEXT NOT NULL,
      full_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      email TEXT,
      legal_specialty TEXT NOT NULL,
      summary TEXT NOT NULL,
      preferred_contact_method TEXT NOT NULL DEFAULT 'phone',
      preferred_date TEXT,
      preferred_time TEXT,
      status TEXT NOT NULL DEFAULT 'new',
      assigned_lawyer_id TEXT REFERENCES team_members(id) ON DELETE SET NULL,
      internal_notes TEXT,
      status_history TEXT NOT NULL DEFAULT '[]',
      confidentiality_acknowledged INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT
    );

    CREATE TABLE IF NOT EXISTS request_attachments (
      id TEXT PRIMARY KEY,
      booking_id TEXT REFERENCES bookings(id) ON DELETE CASCADE,
      consultation_id TEXT REFERENCES consultation_requests(id) ON DELETE CASCADE,
      storage_bucket TEXT NOT NULL DEFAULT 'private-legal-documents',
      storage_path TEXT NOT NULL,
      original_name TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      scan_status TEXT NOT NULL DEFAULT 'verified',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS legal_articles (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      summary TEXT NOT NULL,
      content TEXT NOT NULL,
      specialty TEXT NOT NULL,
      author_id TEXT REFERENCES team_members(id) ON DELETE SET NULL,
      author_name TEXT NOT NULL,
      cover_image_url TEXT,
      keywords TEXT NOT NULL DEFAULT '[]',
      workflow_status TEXT NOT NULL DEFAULT 'draft',
      review_notes TEXT,
      published_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      created_by TEXT,
      updated_by TEXT,
      deleted_at TEXT
    );

    CREATE TABLE IF NOT EXISTS legal_research (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      abstract TEXT NOT NULL,
      content TEXT NOT NULL,
      specialty TEXT NOT NULL,
      author_id TEXT REFERENCES team_members(id) ON DELETE SET NULL,
      author_name TEXT NOT NULL,
      pdf_url TEXT,
      source_info TEXT,
      keywords TEXT NOT NULL DEFAULT '[]',
      workflow_status TEXT NOT NULL DEFAULT 'draft',
      review_notes TEXT,
      published_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      created_by TEXT,
      updated_by TEXT,
      deleted_at TEXT
    );

    CREATE TABLE IF NOT EXISTS legal_reports (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      summary TEXT NOT NULL,
      content TEXT NOT NULL,
      specialty TEXT NOT NULL,
      author_id TEXT REFERENCES team_members(id) ON DELETE SET NULL,
      author_name TEXT NOT NULL,
      pdf_url TEXT,
      report_date TEXT,
      workflow_status TEXT NOT NULL DEFAULT 'draft',
      review_notes TEXT,
      published_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      created_by TEXT,
      updated_by TEXT,
      deleted_at TEXT
    );

    CREATE TABLE IF NOT EXISTS library_categories (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      name_ar TEXT NOT NULL,
      description_ar TEXT,
      display_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT
    );

    CREATE TABLE IF NOT EXISTS legal_library (
      id TEXT PRIMARY KEY,
      category_id TEXT REFERENCES library_categories(id) ON DELETE SET NULL,
      slug TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      document_type TEXT NOT NULL,
      specialty TEXT NOT NULL,
      source_info TEXT NOT NULL,
      published_year TEXT,
      published_date TEXT,
      file_url TEXT,
      allow_download INTEGER NOT NULL DEFAULT 1,
      keywords TEXT NOT NULL DEFAULT '[]',
      view_count INTEGER NOT NULL DEFAULT 0,
      download_count INTEGER NOT NULL DEFAULT 0,
      is_published INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      created_by TEXT,
      updated_by TEXT,
      deleted_at TEXT
    );

    CREATE TABLE IF NOT EXISTS achievements (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      achievement_date TEXT,
      category TEXT NOT NULL DEFAULT 'institutional',
      image_url TEXT,
      document_url TEXT,
      display_order INTEGER NOT NULL DEFAULT 0,
      is_published INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      created_by TEXT,
      updated_by TEXT,
      deleted_at TEXT
    );

    CREATE TABLE IF NOT EXISTS legal_cases (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      short_description TEXT NOT NULL,
      legal_issue TEXT NOT NULL,
      legal_handling TEXT NOT NULL,
      published_outcome TEXT,
      attachments TEXT NOT NULL DEFAULT '[]',
      case_date TEXT,
      is_anonymized_verified INTEGER NOT NULL DEFAULT 1,
      is_published INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      created_by TEXT,
      updated_by TEXT,
      deleted_at TEXT
    );

    CREATE TABLE IF NOT EXISTS media_library (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      media_type TEXT NOT NULL CHECK(media_type IN ('image','video','document')),
      url TEXT NOT NULL,
      poster_url TEXT,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL DEFAULT 0,
      is_public INTEGER NOT NULL DEFAULT 1,
      usage_slot TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      created_by TEXT,
      deleted_at TEXT
    );

    CREATE TABLE IF NOT EXISTS site_pages (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      title_ar TEXT NOT NULL,
      subtitle_ar TEXT,
      content_json TEXT NOT NULL DEFAULT '{}',
      seo_title TEXT,
      seo_description TEXT,
      is_published INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT
    );

    CREATE TABLE IF NOT EXISTS site_sections (
      id TEXT PRIMARY KEY,
      page_slug TEXT NOT NULL DEFAULT 'home',
      section_key TEXT NOT NULL,
      title_ar TEXT NOT NULL,
      subtitle_ar TEXT,
      body_ar TEXT,
      media_url TEXT,
      video_url TEXT,
      poster_url TEXT,
      config_json TEXT NOT NULL DEFAULT '{}',
      display_order INTEGER NOT NULL DEFAULT 0,
      is_visible INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(page_slug, section_key)
    );

    CREATE TABLE IF NOT EXISTS site_settings (
      id TEXT PRIMARY KEY,
      setting_key TEXT NOT NULL UNIQUE,
      setting_value TEXT NOT NULL DEFAULT '{}',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS navigation_items (
      id TEXT PRIMARY KEY,
      label_ar TEXT NOT NULL,
      href TEXT NOT NULL,
      location TEXT NOT NULL DEFAULT 'header',
      display_order INTEGER NOT NULL DEFAULT 0,
      is_visible INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS faqs (
      id TEXT PRIMARY KEY,
      service_id TEXT REFERENCES services(id) ON DELETE CASCADE,
      question_ar TEXT NOT NULL,
      answer_ar TEXT NOT NULL,
      display_order INTEGER NOT NULL DEFAULT 0,
      is_published INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      recipient_profile_id TEXT,
      target_role TEXT,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'booking',
      related_entity_id TEXT,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor_profile_id TEXT,
      actor_username TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT,
      ip_address TEXT,
      outcome TEXT NOT NULL,
      details TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS visitor_sessions (
      id TEXT PRIMARY KEY,
      anonymous_visitor_id TEXT NOT NULL,
      session_token TEXT NOT NULL UNIQUE,
      started_at TEXT NOT NULL,
      last_seen_at TEXT NOT NULL,
      landing_page TEXT NOT NULL,
      referrer_source TEXT,
      utm_source TEXT,
      utm_medium TEXT,
      utm_campaign TEXT,
      country TEXT,
      region TEXT,
      city TEXT,
      device_type TEXT,
      device_vendor TEXT,
      os_name TEXT,
      browser_name TEXT,
      screen_size TEXT,
      connection_type TEXT,
      duration_seconds INTEGER NOT NULL DEFAULT 0,
      page_views INTEGER NOT NULL DEFAULT 1,
      is_returning INTEGER NOT NULL DEFAULT 0,
      analytics_consent INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS visitor_events (
      id TEXT PRIMARY KEY,
      session_id TEXT REFERENCES visitor_sessions(id) ON DELETE CASCADE,
      anonymous_visitor_id TEXT NOT NULL,
      event_type TEXT NOT NULL,
      page_path TEXT NOT NULL,
      previous_page TEXT,
      target_label TEXT,
      target_id TEXT,
      metadata TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS consent_records (
      id TEXT PRIMARY KEY,
      anonymous_visitor_id TEXT NOT NULL,
      essential_accepted INTEGER NOT NULL DEFAULT 1,
      analytics_accepted INTEGER NOT NULL DEFAULT 0,
      marketing_accepted INTEGER NOT NULL DEFAULT 0,
      policy_version TEXT NOT NULL DEFAULT '1.0',
      recorded_at TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS email_logs (
      id TEXT PRIMARY KEY,
      related_entity_type TEXT NOT NULL,
      related_entity_id TEXT,
      recipient_email TEXT NOT NULL,
      subject TEXT NOT NULL,
      delivery_status TEXT NOT NULL,
      provider_message_id TEXT,
      error_message TEXT,
      created_at TEXT NOT NULL
    );
  `);

  runV2SchemaMigrations();
  runV3BilingualMigrations();
  runV4MfaSecurityMigrations();
  seedInitialData();
  seedBilingualData();
}

function ensureColumn(table: string, column: string, definition: string): void {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

function runV2SchemaMigrations(): void {
  ensureColumn('bookings', 'service_slug', 'TEXT');
  ensureColumn('bookings', 'applicant_type', "TEXT NOT NULL DEFAULT 'individual'");
  ensureColumn('bookings', 'applicant_details', "TEXT NOT NULL DEFAULT '{}'");
  ensureColumn('bookings', 'lawsuit_type', 'TEXT');
  ensureColumn('bookings', 'issue_details', "TEXT NOT NULL DEFAULT '{}'");
  ensureColumn('bookings', 'case_details', "TEXT NOT NULL DEFAULT '{}'");
  ensureColumn('bookings', 'urgency_level', "TEXT NOT NULL DEFAULT 'normal'");
  ensureColumn('bookings', 'urgent_deadline', 'TEXT');
  ensureColumn('bookings', 'scheduled_review_at', 'TEXT');
  ensureColumn('bookings', 'follow_up_logs', "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn('services', 'allowed_lawsuit_types', "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn('site_sections', 'mobile_video_url', "TEXT DEFAULT ''");
}

function runV3BilingualMigrations(): void {
  // Team members bilingual + portrait approval + pending specialization flags
  ensureColumn('team_members', 'full_name_en', "TEXT DEFAULT ''");
  ensureColumn('team_members', 'job_title_en', "TEXT DEFAULT ''");
  ensureColumn('team_members', 'qualifications_en', "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn('team_members', 'specializations_en', "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn('team_members', 'specialization_pending', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('team_members', 'bio_en', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('team_members', 'achievements_summary_en', "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn('team_members', 'photo_approved', 'INTEGER NOT NULL DEFAULT 1');
  ensureColumn('team_members', 'photo_status', "TEXT NOT NULL DEFAULT 'approved'");
  ensureColumn('team_members', 'pending_photo_url', 'TEXT');
  ensureColumn('team_members', 'translation_status', "TEXT NOT NULL DEFAULT 'not_created'");
  ensureColumn('team_members', 'en_published', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('team_members', 'source_hash', "TEXT DEFAULT ''");

  // Services & Categories bilingual
  ensureColumn('service_categories', 'name_en', "TEXT DEFAULT ''");
  ensureColumn('service_categories', 'description_en', "TEXT DEFAULT ''");
  ensureColumn('services', 'title_en', "TEXT DEFAULT ''");
  ensureColumn('services', 'short_description_en', "TEXT DEFAULT ''");
  ensureColumn('services', 'detailed_description_en', "TEXT DEFAULT ''");
  ensureColumn('services', 'bullet_points_en', "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn('services', 'legal_specialty_en', "TEXT DEFAULT ''");
  ensureColumn('services', 'faqs_en', "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn('services', 'allowed_lawsuit_types_en', "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn('services', 'seo_title_en', "TEXT DEFAULT ''");
  ensureColumn('services', 'seo_description_en', "TEXT DEFAULT ''");
  ensureColumn('services', 'translation_status', "TEXT NOT NULL DEFAULT 'not_created'");
  ensureColumn('services', 'en_published', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('services', 'source_hash', "TEXT DEFAULT ''");

  // Editorial tables bilingual
  for (const tbl of ['legal_articles', 'legal_research', 'legal_reports']) {
    ensureColumn(tbl, 'title_en', "TEXT DEFAULT ''");
    if (tbl === 'legal_research') {
      ensureColumn(tbl, 'abstract_en', "TEXT DEFAULT ''");
      ensureColumn(tbl, 'source_info_en', "TEXT DEFAULT ''");
    } else {
      ensureColumn(tbl, 'summary_en', "TEXT DEFAULT ''");
    }
    ensureColumn(tbl, 'content_en', "TEXT DEFAULT ''");
    ensureColumn(tbl, 'specialty_en', "TEXT DEFAULT ''");
    ensureColumn(tbl, 'author_name_en', "TEXT DEFAULT ''");
    if (tbl !== 'legal_reports') {
      ensureColumn(tbl, 'keywords_en', "TEXT NOT NULL DEFAULT '[]'");
    }
    ensureColumn(tbl, 'translation_status', "TEXT NOT NULL DEFAULT 'not_created'");
    ensureColumn(tbl, 'en_published', 'INTEGER NOT NULL DEFAULT 0');
    ensureColumn(tbl, 'source_hash', "TEXT DEFAULT ''");
  }

  // Library categories & library items bilingual
  ensureColumn('library_categories', 'name_en', "TEXT DEFAULT ''");
  ensureColumn('library_categories', 'description_en', "TEXT DEFAULT ''");
  ensureColumn('legal_library', 'title_en', "TEXT DEFAULT ''");
  ensureColumn('legal_library', 'description_en', "TEXT DEFAULT ''");
  ensureColumn('legal_library', 'document_type_en', "TEXT DEFAULT ''");
  ensureColumn('legal_library', 'specialty_en', "TEXT DEFAULT ''");
  ensureColumn('legal_library', 'source_info_en', "TEXT DEFAULT ''");
  ensureColumn('legal_library', 'keywords_en', "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn('legal_library', 'translation_status', "TEXT NOT NULL DEFAULT 'not_created'");
  ensureColumn('legal_library', 'en_published', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('legal_library', 'source_hash', "TEXT DEFAULT ''");

  // Achievements & Legal Cases bilingual
  ensureColumn('achievements', 'title_en', "TEXT DEFAULT ''");
  ensureColumn('achievements', 'description_en', "TEXT DEFAULT ''");
  ensureColumn('achievements', 'translation_status', "TEXT NOT NULL DEFAULT 'not_created'");
  ensureColumn('achievements', 'en_published', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('achievements', 'source_hash', "TEXT DEFAULT ''");

  ensureColumn('legal_cases', 'title_en', "TEXT DEFAULT ''");
  ensureColumn('legal_cases', 'category_en', "TEXT DEFAULT ''");
  ensureColumn('legal_cases', 'short_description_en', "TEXT DEFAULT ''");
  ensureColumn('legal_cases', 'legal_issue_en', "TEXT DEFAULT ''");
  ensureColumn('legal_cases', 'legal_handling_en', "TEXT DEFAULT ''");
  ensureColumn('legal_cases', 'published_outcome_en', "TEXT DEFAULT ''");
  ensureColumn('legal_cases', 'translation_status', "TEXT NOT NULL DEFAULT 'not_created'");
  ensureColumn('legal_cases', 'en_published', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('legal_cases', 'source_hash', "TEXT DEFAULT ''");

  // CMS Sections, Pages, Nav, FAQs bilingual
  ensureColumn('site_sections', 'title_en', "TEXT DEFAULT ''");
  ensureColumn('site_sections', 'subtitle_en', "TEXT DEFAULT ''");
  ensureColumn('site_sections', 'body_en', "TEXT DEFAULT ''");
  ensureColumn('site_sections', 'config_json_en', "TEXT NOT NULL DEFAULT '{}'");
  ensureColumn('site_sections', 'translation_status', "TEXT NOT NULL DEFAULT 'not_created'");
  ensureColumn('site_sections', 'en_published', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('site_sections', 'source_hash', "TEXT DEFAULT ''");

  ensureColumn('site_pages', 'title_en', "TEXT DEFAULT ''");
  ensureColumn('site_pages', 'subtitle_en', "TEXT DEFAULT ''");
  ensureColumn('site_pages', 'content_json_en', "TEXT NOT NULL DEFAULT '{}'");
  ensureColumn('site_pages', 'seo_title_en', "TEXT DEFAULT ''");
  ensureColumn('site_pages', 'seo_description_en', "TEXT DEFAULT ''");
  ensureColumn('site_pages', 'translation_status', "TEXT NOT NULL DEFAULT 'not_created'");
  ensureColumn('site_pages', 'en_published', 'INTEGER NOT NULL DEFAULT 0');

  ensureColumn('navigation_items', 'label_en', "TEXT DEFAULT ''");
  ensureColumn('faqs', 'question_en', "TEXT DEFAULT ''");
  ensureColumn('faqs', 'answer_en', "TEXT DEFAULT ''");
  ensureColumn('faqs', 'en_published', 'INTEGER NOT NULL DEFAULT 0');

  db.exec(`
    CREATE TABLE IF NOT EXISTS legal_glossary (
      id TEXT PRIMARY KEY,
      term_ar TEXT NOT NULL,
      term_en TEXT NOT NULL,
      explanation_ar TEXT NOT NULL DEFAULT '',
      explanation_en TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL,
      usage_notes TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      created_by TEXT,
      updated_by TEXT,
      deleted_at TEXT
    );

    CREATE TABLE IF NOT EXISTS translation_history (
      id TEXT PRIMARY KEY,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      source_hash TEXT NOT NULL,
      mode TEXT NOT NULL,
      previous_status TEXT,
      new_status TEXT NOT NULL,
      model_name TEXT,
      glossary_terms_used INTEGER NOT NULL DEFAULT 0,
      translated_snapshot TEXT NOT NULL DEFAULT '{}',
      actor_profile_id TEXT,
      actor_username TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS team_photo_uploads (
      id TEXT PRIMARY KEY,
      original_filename TEXT NOT NULL,
      stored_filename TEXT NOT NULL,
      staged_path TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      sha256_hash TEXT NOT NULL,
      match_status TEXT NOT NULL,
      suggested_member_id TEXT REFERENCES team_members(id) ON DELETE SET NULL,
      confirmed_member_id TEXT REFERENCES team_members(id) ON DELETE SET NULL,
      reason_ar TEXT NOT NULL DEFAULT '',
      reason_en TEXT NOT NULL DEFAULT '',
      is_confirmed INTEGER NOT NULL DEFAULT 0,
      is_discarded INTEGER NOT NULL DEFAULT 0,
      final_public_url TEXT,
      uploaded_by TEXT,
      confirmed_by TEXT,
      created_at TEXT NOT NULL,
      confirmed_at TEXT
    );
  `);
}

function runV4MfaSecurityMigrations(): void {
  // Non-destructive additive columns on profiles for safe MFA staging, replay protection, and lockout
  ensureColumn('profiles', 'mfa_pending_secret_encrypted', 'TEXT');
  ensureColumn('profiles', 'mfa_type', "TEXT NOT NULL DEFAULT 'totp'");
  ensureColumn('profiles', 'mfa_verified_at', 'TEXT');
  ensureColumn('profiles', 'mfa_last_success_at', 'TEXT');
  ensureColumn('profiles', 'mfa_last_totp_step', 'INTEGER');
  ensureColumn('profiles', 'mfa_failed_attempts', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('profiles', 'mfa_locked_until', 'TEXT');
  ensureColumn('profiles', 'last_successful_login_at', 'TEXT');
  ensureColumn('profiles', 'mfa_key_version', 'TEXT');

  // Session visibility & device tracking
  ensureColumn('user_sessions', 'last_seen_at', 'TEXT');
  ensureColumn('user_sessions', 'device_label', 'TEXT');

  // Single-use hashed recovery codes (never stored in plaintext)
  db.exec(`
    CREATE TABLE IF NOT EXISTS mfa_recovery_codes (
      id TEXT PRIMARY KEY,
      profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      code_hash TEXT NOT NULL,
      salt TEXT NOT NULL,
      used_at TEXT,
      revoked_at TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_mfa_recovery_codes_profile ON mfa_recovery_codes(profile_id);

    CREATE TABLE IF NOT EXISTS mfa_recovery_challenges (
      id TEXT PRIMARY KEY,
      profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      method TEXT NOT NULL,
      ip_address TEXT,
      user_agent TEXT,
      expires_at TEXT NOT NULL,
      consumed_at TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_mfa_recovery_challenges_profile ON mfa_recovery_challenges(profile_id);

    -- Prevent deleting the last SUPER_ADMIN role row
    CREATE TRIGGER IF NOT EXISTS trg_prevent_delete_last_super_admin
    BEFORE DELETE ON user_roles
    WHEN OLD.role = 'SUPER_ADMIN'
    BEGIN
      SELECT CASE
        WHEN (SELECT COUNT(*) FROM user_roles WHERE role = 'SUPER_ADMIN' AND id != OLD.id) = 0
        THEN RAISE(ABORT, 'CANNOT_DELETE_LAST_SUPER_ADMIN')
      END;
    END;

    -- Prevent demoting the last SUPER_ADMIN role row
    CREATE TRIGGER IF NOT EXISTS trg_prevent_demote_last_super_admin
    BEFORE UPDATE OF role ON user_roles
    WHEN OLD.role = 'SUPER_ADMIN' AND NEW.role != 'SUPER_ADMIN'
    BEGIN
      SELECT CASE
        WHEN (SELECT COUNT(*) FROM user_roles WHERE role = 'SUPER_ADMIN' AND id != OLD.id) = 0
        THEN RAISE(ABORT, 'CANNOT_DEMOTE_LAST_SUPER_ADMIN')
      END;
    END;

    -- Prevent assigning SUPER_ADMIN to any account other than abraz_superadmin
    CREATE TRIGGER IF NOT EXISTS trg_enforce_super_admin_insert
    BEFORE INSERT ON user_roles
    WHEN NEW.role = 'SUPER_ADMIN'
    BEGIN
      SELECT CASE
        WHEN COALESCE((SELECT username FROM profiles WHERE id = NEW.profile_id), '') != 'abraz_superadmin'
        THEN RAISE(ABORT, 'SUPER_ADMIN_EXCLUSIVE_TO_ABRAZ')
      END;
    END;

    CREATE TRIGGER IF NOT EXISTS trg_enforce_super_admin_update
    BEFORE UPDATE OF role ON user_roles
    WHEN NEW.role = 'SUPER_ADMIN'
    BEGIN
      SELECT CASE
        WHEN COALESCE((SELECT username FROM profiles WHERE id = NEW.profile_id), '') != 'abraz_superadmin'
        THEN RAISE(ABORT, 'SUPER_ADMIN_EXCLUSIVE_TO_ABRAZ')
      END;
    END;
  `);
}

function seedInitialData(): void {
  const now = new Date().toISOString();

  // Seed Permissions
  const permsCount = (db.prepare('SELECT COUNT(*) as c FROM permissions').get() as { c: number }).c;
  if (permsCount === 0) {
    const perms = [
      ['cms.manage', 'إدارة محتوى الموقع والإعدادات', 'CMS'],
      ['media.manage', 'إدارة مكتبة الوسائط والفيديو', 'Media'],
      ['services.manage', 'إدارة الخدمات القانونية', 'Services'],
      ['bookings.view', 'عرض طلبات الحجز والاستشارات', 'Bookings'],
      ['bookings.manage', 'تحديث حالة الطلبات وتعيين المحامين', 'Bookings'],
      ['team.manage', 'إدارة أعضاء الفريق', 'Team'],
      ['users.manage', 'إدارة حسابات المستخدمين والأدوار', 'Users'],
      ['editorial.create', 'إنشاء المقالات والأبحاث والتقارير', 'Editorial'],
      ['editorial.approve', 'اعتماد ونشر المحتوى القانوني', 'Editorial'],
      ['library.manage', 'إدارة المكتبة القانونية الرقمية', 'Library'],
      ['analytics.view', 'عرض تحليلات الزوار والتقارير', 'Analytics'],
      ['audit.view', 'الاطلاع على سجل العمليات والتدقيق', 'Audit'],
    ];
    const stmt = db.prepare('INSERT INTO permissions (id, code, name_ar, module) VALUES (?, ?, ?, ?)');
    for (const [code, name_ar, mod] of perms) {
      stmt.run(newId(), code, name_ar, mod);
    }
  }

  // Seed Exact Team Members from Master Prompt §6
  const teamCount = (db.prepare('SELECT COUNT(*) as c FROM team_members').get() as { c: number }).c;
  if (teamCount === 0) {
    const teamStmt = db.prepare(`
      INSERT INTO team_members (id, slug, full_name, job_title, is_director, qualifications, specializations, bio, photo_url, display_order, is_published, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `);

    teamStmt.run(
      newId(),
      'abdulhameed-al-okaidi',
      'عبد الحميد خليل محمد العكيدي',
      'المدير العام والمحامي المسؤول',
      1,
      JSON.stringify(['بكالوريوس في القانون', 'محامٍ مجاز لدى نقابة المحامين العراقيين']),
      JSON.stringify(['القانون المدني', 'القانون الجزائي', 'قانون الشركات']),
      'يقود مكتب مطرقة القانون للمحاماة والاستشارات القانونية برؤية مؤسسية تركز على حماية المصالح القانونية للشركات والأفراد، وإدارة المخاطر، والتمثيل أمام الجهات القضائية والحكومية داخل جمهورية العراق.',
      '/src/assets/images/director_abdulhameed_portrait_1797545820300.jpg',
      1,
      now,
      now
    );

    teamStmt.run(
      newId(),
      'mohammed-khalil-al-okaidi',
      'محمد خليل محمد العكيدي',
      'مستشار قانوني أول',
      0,
      JSON.stringify(['ماجستير قانون دولي']),
      JSON.stringify(['القانون الدولي', 'العقود التجارية', 'الامتثال القانوني']),
      'مستشار قانوني متخصص في القانون الدولي وصياغة العقود التجارية والاتفاقيات ومراجعة الالتزامات القانونية للشركات.',
      '/src/assets/images/team_mohammed_portrait_1797545818058.jpg',
      2,
      now,
      now
    );

    teamStmt.run(
      newId(),
      'yasser-raad-al-mohammadawi',
      'ياسر رعد برع المحمداوي',
      'محامٍ — القانون الجزائي',
      0,
      JSON.stringify(['بكالوريوس في القانون']),
      JSON.stringify(['القانون الجزائي']),
      'متخصص في الاستشارات الجزائية ودراسة الملفات الجزائية ومتابعة الدعاوى والإجراءات التحقيقية والقضائية وفق الوكالات والتكليفات.',
      '/src/assets/images/team_yasser_portrait_1797545819174.jpg',
      3,
      now,
      now
    );

    teamStmt.run(
      newId(),
      'sajjad-kadhim-al-saadi',
      'سجاد كاظم جواد الساعدي',
      'محامٍ — القانون الجزائي والمدني',
      0,
      JSON.stringify(['بكالوريوس في القانون']),
      JSON.stringify(['القانون الجزائي', 'القانون المدني']),
      'يختص بمتابعة القضايا المدنية والجزائية، والمطالبات المالية، والنزاعات التعاقدية، وتقديم الدعم القانوني المستمر.',
      '/src/assets/images/team_sajjad_portrait_1797545818487.jpg',
      4,
      now,
      now
    );

    teamStmt.run(
      newId(),
      'ali-katea-al-kaabi',
      'علي كاطع جاعد الكعبي',
      'محامٍ — القانون المدني',
      0,
      JSON.stringify(['بكالوريوس في القانون']),
      JSON.stringify(['القانون المدني']),
      'متخصص في القضايا المدنية، والتعويضات، ومراجعة العقود، وتنظيم الحقوق والالتزامات المدنية.',
      '/src/assets/images/team_ali_portrait_1797545819229.jpg',
      5,
      now,
      now
    );
  }

  // Seed & Sync 13 Core Legal Services (admin-editable and toggleable)
  const catStmt = db.prepare(`
    INSERT INTO service_categories (id, slug, name_ar, description_ar, icon_name, display_order, is_published, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
  `);
  const srvStmt = db.prepare(`
    INSERT INTO services (id, category_id, slug, title_ar, short_description, detailed_description, bullet_points, legal_specialty, icon_name, faqs, allowed_lawsuit_types, seo_title, seo_description, display_order, is_published, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
  `);

  CORE_SERVICES_V2.forEach((s, idx) => {
    const existing = db.prepare('SELECT id, allowed_lawsuit_types FROM services WHERE slug = ?').get(s.slug) as
      | { id: string; allowed_lawsuit_types?: string }
      | undefined;
    const allowedLawsuits = JSON.stringify(getLawsuitTypesForService(s.slug));
    if (!existing) {
      let existingCat = db.prepare('SELECT id FROM service_categories WHERE slug = ?').get(s.slug) as { id: string } | undefined;
      const catId = existingCat?.id || newId();
      if (!existingCat) {
        catStmt.run(catId, s.slug, s.title_ar, s.short_description, s.icon_name, idx + 1, now, now);
      }
      srvStmt.run(
        newId(),
        catId,
        s.slug,
        s.title_ar,
        s.short_description,
        s.detailed_description,
        JSON.stringify(s.bullets),
        s.legal_specialty,
        s.icon_name,
        JSON.stringify(s.faqs),
        allowedLawsuits,
        `${s.title_ar} | مطرقة القانون`,
        s.short_description,
        idx + 1,
        now,
        now
      );
    } else if (!existing.allowed_lawsuit_types || existing.allowed_lawsuit_types === '[]') {
      db.prepare('UPDATE services SET allowed_lawsuit_types = ? WHERE id = ?').run(allowedLawsuits, existing.id);
    }
  });

  // Seed 10 Library Categories
  const libCatCount = (db.prepare('SELECT COUNT(*) as c FROM library_categories').get() as { c: number }).c;
  if (libCatCount === 0) {
    const cats = [
      ['iraqi-laws', 'القوانين العراقية'],
      ['legislation', 'التشريعات'],
      ['regulations', 'الأنظمة والتعليمات'],
      ['judicial-decisions', 'القرارات القضائية المنشورة'],
      ['legal-research', 'البحوث القانونية'],
      ['academic-studies', 'الدراسات الأكاديمية'],
      ['books-references', 'الكتب والمراجع'],
      ['contracts-templates', 'العقود والنماذج القانونية'],
      ['legal-reports', 'التقارير القانونية'],
      ['specialized-articles', 'المقالات المتخصصة'],
    ];
    const stmt = db.prepare(
      'INSERT INTO library_categories (id, slug, name_ar, display_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
    );
    cats.forEach(([slug, name_ar], i) => stmt.run(newId(), slug, name_ar, i + 1, now, now));
  }

  // Seed Public Legal Library Reference Entries (Iraqi statutory references — factual & non-fabricated)
  const libCount = (db.prepare('SELECT COUNT(*) as c FROM legal_library').get() as { c: number }).c;
  if (libCount === 0) {
    const getCatId = (slug: string) =>
      (db.prepare('SELECT id FROM library_categories WHERE slug = ?').get(slug) as { id: string } | undefined)?.id ?? null;
    const libStmt = db.prepare(`
      INSERT INTO legal_library (id, category_id, slug, title, description, document_type, specialty, source_info, published_year, published_date, allow_download, keywords, is_published, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 1, ?, ?)
    `);
    libStmt.run(
      newId(),
      getCatId('iraqi-laws'),
      'iraqi-civil-code-40-1951',
      'القانون المدني العراقي رقم (40) لسنة 1951 وتعديلاته',
      'المرجع التشريعي الأساسي المنظم للالتزامات والعقود والحقوق العينية والتعويض في جمهورية العراق.',
      'قانون اتحادي نافذ',
      'القانون المدني',
      'الوقائع العراقية — التشريعات النافذة',
      '1951',
      '1951-09-08',
      JSON.stringify(['القانون المدني', 'العقود', 'الالتزامات', 'التعويض']),
      now,
      now
    );
    libStmt.run(
      newId(),
      getCatId('iraqi-laws'),
      'iraqi-companies-law-21-1997',
      'قانون الشركات العراقي رقم (21) لسنة 1997 المعدل',
      'الإطار القانوني المنظم لتأسيس الشركات وتسجيلها وإدارتها واندماجها وتصفيتها أمام دائرة تسجيل الشركات.',
      'قانون اتحادي نافذ',
      'قانون الشركات والأعمال',
      'الوقائع العراقية — وزارة التجارة',
      '1997',
      '1997-08-29',
      JSON.stringify(['قانون الشركات', 'تأسيس الشركات', 'دائرة تسجيل الشركات']),
      now,
      now
    );
    libStmt.run(
      newId(),
      getCatId('iraqi-laws'),
      'iraqi-penal-code-111-1969',
      'قانون العقوبات العراقي رقم (111) لسنة 1969 وتعديلاته',
      'التشريع الجزائي الأساسي المحدد للجرائم والعقوبات والأركان القانونية في جمهورية العراق.',
      'قانون اتحادي نافذ',
      'القانون الجزائي',
      'الوقائع العراقية — التشريعات الجزائية',
      '1969',
      '1969-12-15',
      JSON.stringify(['قانون العقوبات', 'القانون الجزائي', 'الدعاوى الجزائية']),
      now,
      now
    );
  }

  // Seed Initial Published Editorial Article by Firm Team
  const artCount = (db.prepare('SELECT COUNT(*) as c FROM legal_articles').get() as { c: number }).c;
  if (artCount === 0) {
    const director = db.prepare('SELECT id, full_name FROM team_members WHERE is_director = 1 LIMIT 1').get() as
      | { id: string; full_name: string }
      | undefined;
    const mohammed = db.prepare("SELECT id, full_name FROM team_members WHERE slug = 'mohammed-khalil-al-okaidi'").get() as
      | { id: string; full_name: string }
      | undefined;

    const artStmt = db.prepare(`
      INSERT INTO legal_articles (id, slug, title, summary, content, specialty, author_id, author_name, keywords, workflow_status, published_at, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'published', ?, ?, ?)
    `);

    artStmt.run(
      newId(),
      'preventive-contract-review-for-companies',
      'الوقاية القانونية ومراجعة العقود التجارية لحماية استقرار الشركات',
      'إطار عملي حول دور الصياغة الدقيقة ومراجعة الالتزامات التعاقدية في تفادي النزاعات القضائية والمخاطر التشغيلية للشركات في العراق.',
      'تعد العقود التجارية حجر الأساس في تنظيم العلاقة بين الشركة والمتعاملين معها من موردين ومقاولين وشركاء. إن إغفال تحديد آليات تسوية النزاعات أو شروط القوة القاهرة أو نطاق المسؤولية التعاقدية قد يعرض المؤسسة لخسائر مالية وإجراءات قضائية طويلة.\n\nتعتمد منهجية مطرقة القانون في مراجعة العقود على ثلاث ركائز: فحص التوافق مع القوانين العراقية النافذة، وتحليل المخاطر التشغيلية للمندوبين والالتزامات المالية، وصياغة بنود واضحة وقابلة للتنفيذ تحمي مصالح الشركة.',
      'قانون الشركات والأعمال',
      director?.id ?? null,
      director?.full_name ?? 'عبد الحميد خليل محمد العكيدي',
      JSON.stringify(['صياغة العقود', 'إدارة المخاطر', 'الشركات العراقية']),
      now,
      now,
      now
    );

    const resStmt = db.prepare(`
      INSERT INTO legal_research (id, slug, title, abstract, content, specialty, author_id, author_name, source_info, keywords, workflow_status, published_at, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'published', ?, ?, ?)
    `);
    resStmt.run(
      newId(),
      'international-commercial-contracts-compliance',
      'الامتثال القانوني في العقود التجارية العابرة للحدود وتأثيره على الشركات العاملة في العراق',
      'دراسة تحليلية للضوابط القانونية التي تحكم اختيار القانون الواجب التطبيق والاختصاص القضائي والتحكيم في التعاقدات التجارية الدولية.',
      'تواجه الشركات المتعاملة مع أطراف أجنبية تحديات تتعلق بتنازع القوانين، والاختصاص القضائي، والتنفيذ، والضوابط الكمركية والضريبية داخل العراق.\n\nتستعرض هذه الدراسة الأطر النظامية التي تضمن حماية المصالح القانونية للشركات الوطنية والمستثمرين عند إبرام الاتفاقيات التجارية، مع مراعاة قواعد النظام العام العراقي والتشريعات الضريبية والكمركية.',
      'القانون الدولي',
      mohammed?.id ?? null,
      mohammed?.full_name ?? 'محمد خليل محمد العكيدي',
      'قسم البحوث والدراسات — مطرقة القانون',
      JSON.stringify(['القانون الدولي', 'العقود التجارية', 'الامتثال']),
      now,
      now,
      now
    );
  }

  // Seed Site Sections & CMS Settings
  const secCount = (db.prepare('SELECT COUNT(*) as c FROM site_sections').get() as { c: number }).c;
  if (secCount === 0) {
    const secStmt = db.prepare(`
      INSERT INTO site_sections (id, page_slug, section_key, title_ar, subtitle_ar, body_ar, media_url, video_url, mobile_video_url, poster_url, config_json, display_order, is_visible, created_at, updated_at)
      VALUES (?, 'home', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `);
    secStmt.run(
      newId(),
      'hero',
      'نحمي مصالحكم القانونية، ونؤسس لاستقرار أعمالكم.',
      'مطرقة القانون للمحاماة والاستشارات القانونية',
      'نقدم حلولاً قانونية متكاملة للأفراد والشركات، من خلال فريق متخصص يجمع بين الخبرة القانونية والفهم العملي لطبيعة الأعمال، بما يعزز الحماية القانونية ويحد من المخاطر ويدعم استدامة النشاط.',
      '/src/assets/images/hero_legal_architecture_1797545818756.jpg',
      '/media/hero-cinematic.mp4',
      '/media/hero-cinematic-mobile.mp4',
      '/src/assets/images/hero_legal_architecture_1797545818756.jpg',
      JSON.stringify({ primaryCta: 'تقديم طلب خدمة قانونية', secondaryCta: 'استعراض خدماتنا' }),
      1,
      now,
      now
    );
    secStmt.run(
      newId(),
      'about',
      'من نحن ومنهجيتنا المؤسسية',
      'ثقة، دقة، وحماية قانونية شاملة',
      'مطرقة القانون شركة محاماة واستشارات قانونية متخصصة تقدم خدماتها للأفراد والشركات داخل جمهورية العراق، وفق منهجية تقوم على الوقاية القانونية، والدراسة الدقيقة للمواقف القانونية، والالتزام الصارم بالسرية المهنية.',
      '/src/assets/images/hero_legal_architecture_1797545818756.jpg',
      '',
      '',
      '',
      JSON.stringify({
        vision: 'أن نكون المرجع القانوني المؤسسي الأكثر موثوقية للشركات والأفراد في حماية مصالحهم وتحصين أعمالهم من المخاطر.',
        mission: 'تقديم استشارات وتمثيل قانوني دقيق وعملي يجمع بين العمق التشريعي والفهم التجاري لمتطلبات العمل.',
        coverage: 'جمهورية العراق',
      }),
      2,
      now,
      now
    );
  } else {
    // Backfill v2 cinematic video defaults if hero currently has no video_url
    const heroRow = db.prepare("SELECT id, video_url, mobile_video_url FROM site_sections WHERE section_key = 'hero'").get() as
      | { id: string; video_url?: string; mobile_video_url?: string }
      | undefined;
    if (heroRow && !heroRow.video_url) {
      db.prepare("UPDATE site_sections SET video_url = '/media/hero-cinematic.mp4', mobile_video_url = '/media/hero-cinematic-mobile.mp4' WHERE id = ?").run(
        heroRow.id
      );
    }
  }

  const settingsCount = (db.prepare('SELECT COUNT(*) as c FROM site_settings').get() as { c: number }).c;
  if (settingsCount === 0) {
    const setStmt = db.prepare('INSERT INTO site_settings (id, setting_key, setting_value, updated_at) VALUES (?, ?, ?, ?)');
    setStmt.run(
      newId(),
      'branding',
      JSON.stringify({
        firmNameAr: 'مطرقة القانون للمحاماة والاستشارات القانونية',
        firmNameEn: 'LAW HAMMER – LEGAL & CONSULTANCY',
        logoUrl: '/assets/law_hammer_emblem_transparent.png',
        primaryColor: '#111318',
        accentColor: '#B89A62',
        ivoryColor: '#F7F5F0',
        domain: 'https://lawhammer.legal',
        email: 'lawhammer2026@gmail.com',
        phone: '',
        address: 'بغداد، الحارثية، شارع الزيتون، خلف مديرية تحقيقات بغداد',
        coverageNote: 'نطاق تقديم الخدمات داخل جمهورية العراق',
        socialLinks: { linkedin: '', x: '', facebook: '', instagram: '' },
        abrazCredit: 'Digital Platform Developed in Collaboration with ABRAZ',
        abrazUrl: 'https://iraqabraz.com',
      }),
      now
    );
    setStmt.run(
      newId(),
      'seo',
      JSON.stringify({
        defaultTitle: 'مطرقة القانون للمحاماة والاستشارات القانونية | LAW HAMMER',
        defaultDescription:
          'نقدم حلولاً قانونية متكاملة للأفراد والشركات في جمهورية العراق من خلال فريق متخصص في القانون المدني والجزائي وقانون الشركات.',
        keywords: 'مطرقة القانون, محاماة العراق, استشارات قانونية للشركات, تأسيس شركات العراق, LAW HAMMER',
      }),
      now
    );
  } else {
    const brandingRow = db.prepare("SELECT id, setting_value FROM site_settings WHERE setting_key = 'branding'").get() as
      | { id: string; setting_value: string }
      | undefined;
    if (brandingRow) {
      try {
        const parsedBranding = JSON.parse(brandingRow.setting_value);
        if (parsedBranding?.email === 'info@lawhammer.legal') {
          parsedBranding.email = 'lawhammer2026@gmail.com';
          db.prepare('UPDATE site_settings SET setting_value = ?, updated_at = ? WHERE id = ?').run(
            JSON.stringify(parsedBranding),
            now,
            brandingRow.id
          );
        }
      } catch {
        // ignore invalid json
      }
    }
  }

  // Ensure Intro Splash CMS Setting exists
  const introExists = db.prepare("SELECT id FROM site_settings WHERE setting_key = 'intro'").get();
  if (!introExists) {
    db.prepare('INSERT INTO site_settings (id, setting_key, setting_value, updated_at) VALUES (?, ?, ?, ?)').run(
      newId(),
      'intro',
      JSON.stringify({
        enabled: true,
        durationMs: 2800,
        titleAr: 'مطرقة القانون للمحاماة والاستشارات القانونية',
        titleEn: 'LAW HAMMER',
        taglineAr: 'حيث تلتقي الخبرة القانونية بالثقة.',
        logoUrl: '/assets/law_hammer_emblem_transparent.png',
      }),
      now
    );
  }

  const navCount = (db.prepare('SELECT COUNT(*) as c FROM navigation_items').get() as { c: number }).c;
  if (navCount === 0) {
    const navStmt = db.prepare(
      'INSERT INTO navigation_items (id, label_ar, href, location, display_order, is_visible, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?)'
    );
    [
      ['الرئيسية', '/', 'header', 1],
      ['الخدمات', '/services', 'header', 2],
      ['فريق العمل', '/team', 'header', 3],
      ['المكتبة', '/library', 'header', 4],
      ['تتبع الطلب', '/track', 'header', 5],
    ].forEach(([label, href, loc, ord]) => navStmt.run(newId(), label, href, loc, ord, now, now));
  } else {
    const hasTrackNav = db.prepare("SELECT id FROM navigation_items WHERE href = '/track'").get();
    if (!hasTrackNav) {
      db.prepare("UPDATE navigation_items SET label_ar = 'تتبع الطلب', href = '/track', updated_at = ? WHERE location = 'header' AND display_order = 5 AND href = '/about'").run(now);
    }
  }

  // Seed Media Library entries for assets & cinematic hero videos
  const mediaCount = (db.prepare('SELECT COUNT(*) as c FROM media_library').get() as { c: number }).c;
  if (mediaCount === 0) {
    const mediaStmt = db.prepare(`
      INSERT INTO media_library (id, title, media_type, url, poster_url, mime_type, size_bytes, is_public, usage_slot, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 0, 1, ?, ?, ?)
    `);
    mediaStmt.run(newId(), 'الخلفية المعمارية الافتتاحية', 'image', '/src/assets/images/hero_legal_architecture_1797545818756.jpg', '', 'image/jpeg', 'hero', now, now);
    mediaStmt.run(newId(), 'فيديو الهيرو السينمائي (سطح المكتب)', 'video', '/media/hero-cinematic.mp4', '/src/assets/images/hero_legal_architecture_1797545818756.jpg', 'video/mp4', 'hero_video', now, now);
    mediaStmt.run(newId(), 'فيديو الهيرو السينمائي (الهاتف)', 'video', '/media/hero-cinematic-mobile.mp4', '/src/assets/images/hero_legal_architecture_1797545818756.jpg', 'video/mp4', 'hero_video_mobile', now, now);
    mediaStmt.run(newId(), 'صورة المدير — عبد الحميد العكيدي', 'image', '/src/assets/images/director_abdulhameed_portrait_1797545820300.jpg', '', 'image/jpeg', 'team', now, now);
    mediaStmt.run(newId(), 'شعار مطرقة القانون الذهبي', 'image', '/assets/law_hammer_emblem_transparent.png', '', 'image/png', 'logo', now, now);
  }
}

interface BilingualLawyerSeed {
  legacySlug?: string;
  slug: string;
  full_name: string;
  full_name_en: string;
  job_title: string;
  job_title_en: string;
  is_director: number;
  qualifications: string[];
  qualifications_en: string[];
  specializations: string[];
  specializations_en: string[];
  specialization_pending: number;
  bio: string;
  bio_en: string;
  photo_url: string;
  display_order: number;
}

const SIX_LAWYERS_SEED: BilingualLawyerSeed[] = [
  {
    legacySlug: 'abdulhameed-al-okaidi',
    slug: 'abdulhamid-khalil-mohammed',
    full_name: 'عبدالحميد خليل محمد',
    full_name_en: 'Abdulhamid Khalil Mohammed',
    job_title: 'مدير الشركة',
    job_title_en: 'Managing Director',
    is_director: 1,
    qualifications: [],
    qualifications_en: [],
    specializations: ['القانون المدني', 'القانون الجزائي', 'قانون الشركات'],
    specializations_en: ['Civil Law', 'Criminal Law', 'Corporate Law'],
    specialization_pending: 0,
    bio: 'مدير شركة مطرقة القانون للمحاماة والاستشارات القانونية، يشرف على التوجيه المؤسسي وأعمال القانون المدني والجزائي وقانون الشركات.',
    bio_en: 'Managing Director of Law Hammer Legal & Consultancy, overseeing institutional legal strategy across Civil Law, Criminal Law, and Corporate Law.',
    photo_url: '/assets/aistudio/Abdulhamid_Khalil_Mohammed_3b3855d8.jpg',
    display_order: 1,
  },
  {
    slug: 'osama-latif-aziz',
    full_name: 'أسامة لطيف عزيز',
    full_name_en: 'Osama Latif Aziz',
    job_title: 'عضو الفريق القانوني',
    job_title_en: 'Legal Team Member',
    is_director: 0,
    qualifications: [],
    qualifications_en: [],
    specializations: [],
    specializations_en: [],
    specialization_pending: 1,
    bio: 'عضو في الفريق القانوني لشركة مطرقة القانون؛ التخصص القانوني الدقيق قيد التحديد والاعتماد من قبل الإدارة.',
    bio_en: 'Member of the Law Hammer legal team; specific legal specialization is pending formal assignment and approval by management.',
    photo_url: '/assets/aistudio/Osama_Latif_Aziz_bac6b1d0.jpg',
    display_order: 2,
  },
  {
    legacySlug: 'mohammed-khalil-al-okaidi',
    slug: 'mohammed-khalil-mohammed',
    full_name: 'محمد خليل محمد',
    full_name_en: 'Mohammed Khalil Mohammed',
    job_title: 'مستشار قانوني — القانون الدولي',
    job_title_en: 'Legal Counsel — International Law',
    is_director: 0,
    qualifications: ['ماجستير في القانون الدولي'],
    qualifications_en: ['Master’s Degree in International Law'],
    specializations: ['القانون الدولي'],
    specializations_en: ['International Law'],
    specialization_pending: 0,
    bio: 'حاصل على شهادة الماجستير في القانون الدولي، ومتخصص في قضايا القانون الدولي والأطر التعاقدية العابرة للحدود.',
    bio_en: 'Holds a Master’s Degree in International Law, specializing in Public and Private International Law and cross-border legal frameworks.',
    photo_url: '/assets/aistudio/Mohammed_Khalil_Mohammed_72113ab9.jpg',
    display_order: 3,
  },
  {
    legacySlug: 'sajjad-kadhim-al-saadi',
    slug: 'sajjad-jawad-kadhim',
    full_name: 'سجاد جواد كاظم',
    full_name_en: 'Sajjad Jawad Kadhim',
    job_title: 'محامٍ — القانون الجزائي والمدني',
    job_title_en: 'Lawyer — Criminal Law & Civil Law',
    is_director: 0,
    qualifications: [],
    qualifications_en: [],
    specializations: ['القانون الجزائي', 'القانون المدني'],
    specializations_en: ['Criminal Law', 'Civil Law'],
    specialization_pending: 0,
    bio: 'محامٍ متخصص في القضايا الجزائية والمدنية، يتولى دراسة الملفات ومتابعة الدعاوى ضمن الاختصاصين الجزائي والمدني.',
    bio_en: 'Practising lawyer specializing in Criminal Law and Civil Law litigation and case preparation.',
    photo_url: '/assets/aistudio/Sajjad_Jawad_Kadhim_f576025a.jpg',
    display_order: 4,
  },
  {
    legacySlug: 'yasser-raad-al-mohammadawi',
    slug: 'yasser-raad-baraa',
    full_name: 'ياسر رعد برع',
    full_name_en: 'Yasser Raad Baraa',
    job_title: 'محامٍ — القانون الجزائي',
    job_title_en: 'Lawyer — Criminal Law',
    is_director: 0,
    qualifications: [],
    qualifications_en: [],
    specializations: ['القانون الجزائي'],
    specializations_en: ['Criminal Law'],
    specialization_pending: 0,
    bio: 'محامٍ متخصص في القانون الجزائي والدعاوى الجزائية.',
    bio_en: 'Lawyer specializing in Criminal Law and criminal defence proceedings.',
    photo_url: '/assets/aistudio/Yasser_Raad_Baraa_97f368e8.jpg',
    display_order: 5,
  },
  {
    legacySlug: 'ali-katea-al-kaabi',
    slug: 'ali-kati-jaad',
    full_name: 'علي كاطع جاعد',
    full_name_en: 'Ali Kati Jaad',
    job_title: 'محامٍ — القانون المدني',
    job_title_en: 'Lawyer — Civil Law',
    is_director: 0,
    qualifications: [],
    qualifications_en: [],
    specializations: ['القانون المدني'],
    specializations_en: ['Civil Law'],
    specialization_pending: 0,
    bio: 'محامٍ متخصص في القانون المدني والمنازعات المدنية.',
    bio_en: 'Lawyer specializing in Civil Law and civil obligations.',
    photo_url: '/assets/aistudio/Ali_Kati_Jaad_c52354e6.jpg',
    display_order: 6,
  },
];

function seedBilingualData(): void {
  const now = new Date().toISOString();

  // 1. Reconcile exact 6 team members without creating duplicates
  for (const m of SIX_LAWYERS_SEED) {
    let existing = db.prepare('SELECT * FROM team_members WHERE slug = ?').get(m.slug) as any;
    if (!existing && m.legacySlug) {
      existing = db.prepare('SELECT * FROM team_members WHERE slug = ?').get(m.legacySlug) as any;
    }

    const srcHash = computeSourceHash([m.full_name, m.job_title, m.qualifications, m.specializations, m.bio]);

    if (!existing) {
      db.prepare(`
        INSERT INTO team_members (
          id, slug, full_name, full_name_en, job_title, job_title_en, is_director,
          qualifications, qualifications_en, specializations, specializations_en, specialization_pending,
          bio, bio_en, photo_url, photo_approved, photo_status,
          display_order, is_published, translation_status, en_published, source_hash, created_at, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'approved', ?, 1, 'published', 1, ?, ?, ?)
      `).run(
        newId(),
        m.slug,
        m.full_name,
        m.full_name_en,
        m.job_title,
        m.job_title_en,
        m.is_director,
        JSON.stringify(m.qualifications),
        JSON.stringify(m.qualifications_en),
        JSON.stringify(m.specializations),
        JSON.stringify(m.specializations_en),
        m.specialization_pending,
        m.bio,
        m.bio_en,
        m.photo_url,
        m.display_order,
        srcHash,
        now,
        now
      );
    } else if (!existing.full_name_en || (m.legacySlug && existing.slug === m.legacySlug)) {
      // Only migrate legacy v1/v2 seed rows once so manual admin edits afterwards are preserved
      db.prepare(`
        UPDATE team_members SET
          slug = ?, full_name = ?, full_name_en = ?, job_title = ?, job_title_en = ?,
          is_director = ?, qualifications = ?, qualifications_en = ?,
          specializations = ?, specializations_en = ?, specialization_pending = ?,
          bio = ?, bio_en = ?, photo_url = ?, photo_approved = 1, photo_status = 'approved',
          display_order = ?, translation_status = 'published', en_published = 1, source_hash = ?, updated_at = ?
        WHERE id = ?
      `).run(
        m.slug,
        m.full_name,
        m.full_name_en,
        m.job_title,
        m.job_title_en,
        m.is_director,
        JSON.stringify(m.qualifications),
        JSON.stringify(m.qualifications_en),
        JSON.stringify(m.specializations),
        JSON.stringify(m.specializations_en),
        m.specialization_pending,
        m.bio,
        m.bio_en,
        m.photo_url,
        m.display_order,
        srcHash,
        now,
        existing.id
      );
    } else if (!existing.photo_url || String(existing.photo_url).startsWith('/src/assets/')) {
      db.prepare("UPDATE team_members SET photo_url = ?, photo_approved = 1, photo_status = 'approved' WHERE id = ?").run(
        m.photo_url,
        existing.id
      );
    }
  }

  // 2. Backfill EN fields for CORE_SERVICES_V2 if empty
  for (const s of CORE_SERVICES_V2) {
    const existing = db.prepare('SELECT id, title_en, allowed_lawsuit_types FROM services WHERE slug = ?').get(s.slug) as
      | { id: string; title_en?: string; allowed_lawsuit_types?: string }
      | undefined;
    if (existing && !existing.title_en) {
      const arLawsuits = getLawsuitTypesForService(s.slug);
      const enLawsuits = arLawsuits.map((lt) => LAWSUIT_TYPE_EN_MAP[lt] || lt);
      const srcHash = computeSourceHash([s.title_ar, s.short_description, s.detailed_description, s.bullets, s.legal_specialty]);
      db.prepare(`
        UPDATE services SET
          title_en = ?, short_description_en = ?, detailed_description_en = ?,
          bullet_points_en = ?, legal_specialty_en = ?, faqs_en = ?,
          allowed_lawsuit_types_en = ?, seo_title_en = ?, seo_description_en = ?,
          translation_status = 'published', en_published = 1, source_hash = ?
        WHERE id = ?
      `).run(
        s.title_en,
        s.short_description_en,
        s.detailed_description_en,
        JSON.stringify(s.bullets_en),
        s.legal_specialty_en,
        JSON.stringify(s.faqs_en),
        JSON.stringify(enLawsuits),
        `${s.title_en} | LAW HAMMER`,
        s.short_description_en,
        srcHash,
        existing.id
      );
    }
    db.prepare('UPDATE service_categories SET name_en = ?, description_en = ? WHERE slug = ? AND (name_en IS NULL OR name_en = \'\')').run(
      s.title_en,
      s.short_description_en,
      s.slug
    );
  }

  // 3. Backfill EN fields for Library Categories
  const libCatEn: Record<string, string> = {
    'iraqi-laws': 'Iraqi Statutes',
    legislation: 'Legislation',
    regulations: 'Regulations & Directives',
    'judicial-decisions': 'Published Judicial Decisions',
    'legal-research': 'Legal Research',
    'academic-studies': 'Academic Studies',
    'books-references': 'Books & Legal References',
    'contracts-templates': 'Contracts & Legal Precedents',
    'legal-reports': 'Legal Reports',
    'specialized-articles': 'Specialized Legal Articles',
  };
  for (const [slug, nameEn] of Object.entries(libCatEn)) {
    db.prepare("UPDATE library_categories SET name_en = ? WHERE slug = ? AND (name_en IS NULL OR name_en = '')").run(nameEn, slug);
  }

  // 4. Backfill EN fields for initial Legal Library items
  const libTranslations: Record<
    string,
    { title_en: string; description_en: string; document_type_en: string; specialty_en: string; source_info_en: string; keywords_en: string[] }
  > = {
    'iraqi-civil-code-40-1951': {
      title_en: 'Iraqi Civil Code No. (40) of 1951 (as Amended)',
      description_en: 'The foundational statutory code governing civil obligations, contracts, real property rights, and civil liability in the Republic of Iraq.',
      document_type_en: 'Federal Statute in Force',
      specialty_en: 'Civil Law',
      source_info_en: 'Al-Waqai Al-Iraqiya (Official Gazette)',
      keywords_en: ['Civil Code', 'Contracts', 'Obligations', 'Compensation'],
    },
    'iraqi-companies-law-21-1997': {
      title_en: 'Iraqi Companies Law No. (21) of 1997 (as Amended)',
      description_en: 'The statutory framework governing company incorporation, corporate governance, mergers, and liquidation before the Companies Registrar.',
      document_type_en: 'Federal Statute in Force',
      specialty_en: 'Corporate & Commercial Law',
      source_info_en: 'Al-Waqai Al-Iraqiya — Ministry of Trade',
      keywords_en: ['Companies Law', 'Company Formation', 'Companies Registrar'],
    },
    'iraqi-penal-code-111-1969': {
      title_en: 'Iraqi Penal Code No. (111) of 1969 (as Amended)',
      description_en: 'The principal criminal legislation defining offences, criminal liability elements, and penalties in the Republic of Iraq.',
      document_type_en: 'Federal Statute in Force',
      specialty_en: 'Criminal Law',
      source_info_en: 'Al-Waqai Al-Iraqiya — Criminal Legislation',
      keywords_en: ['Penal Code', 'Criminal Law', 'Criminal Proceedings'],
    },
  };
  for (const [slug, tr] of Object.entries(libTranslations)) {
    const row = db.prepare('SELECT id, title, description, document_type, specialty, source_info, title_en FROM legal_library WHERE slug = ?').get(slug) as any;
    if (row && !row.title_en) {
      db.prepare(`
        UPDATE legal_library SET
          title_en = ?, description_en = ?, document_type_en = ?, specialty_en = ?, source_info_en = ?, keywords_en = ?,
          translation_status = 'published', en_published = 1, source_hash = ?
        WHERE id = ?
      `).run(
        tr.title_en,
        tr.description_en,
        tr.document_type_en,
        tr.specialty_en,
        tr.source_info_en,
        JSON.stringify(tr.keywords_en),
        computeSourceHash([row.title, row.description, row.document_type, row.specialty, row.source_info]),
        row.id
      );
    }
  }

  // 5. Backfill EN fields for initial Article and Research
  const seedArticle = db.prepare("SELECT id, title, summary, content, title_en FROM legal_articles WHERE slug = 'preventive-contract-review-for-companies'").get() as any;
  if (seedArticle && !seedArticle.title_en) {
    db.prepare(`
      UPDATE legal_articles SET
        title_en = ?, summary_en = ?, content_en = ?, specialty_en = ?, author_name_en = ?, keywords_en = ?,
        translation_status = 'published', en_published = 1, source_hash = ?
      WHERE id = ?
    `).run(
      'Preventive Legal Review and Commercial Contracting to Safeguard Corporate Stability',
      'A practical legal framework examining how precise commercial drafting and pre-signing contract vetting mitigate litigation exposure and operational risk in Iraq.',
      'Commercial agreements form the structural backbone of corporate relationships with suppliers, contractors, and business partners. Omitting clear dispute-resolution mechanisms, force majeure protections, or well-defined contractual liability caps exposes enterprises to prolonged judicial disputes and financial loss.\n\nLaw Hammer’s contract review methodology rests on three institutional pillars: verifying statutory compliance under applicable Iraqi legislation, assessing operational risks relating to corporate representatives and payment terms, and drafting clear, enforceable clauses that protect enterprise stability.',
      'Corporate & Commercial Law',
      'Abdulhamid Khalil Mohammed',
      JSON.stringify(['Contract Drafting', 'Risk Management', 'Iraqi Corporations']),
      computeSourceHash([seedArticle.title, seedArticle.summary, seedArticle.content]),
      seedArticle.id
    );
  }

  const seedResearch = db.prepare("SELECT id, title, abstract, content, title_en FROM legal_research WHERE slug = 'international-commercial-contracts-compliance'").get() as any;
  if (seedResearch && !seedResearch.title_en) {
    db.prepare(`
      UPDATE legal_research SET
        title_en = ?, abstract_en = ?, content_en = ?, specialty_en = ?, author_name_en = ?, source_info_en = ?, keywords_en = ?,
        translation_status = 'published', en_published = 1, source_hash = ?
      WHERE id = ?
    `).run(
      'Legal Compliance in Cross-Border Commercial Contracts and Its Impact on Companies Operating in Iraq',
      'An analytical study of the statutory rules governing choice of law, jurisdiction, and arbitration in international commercial agreements involving Iraqi entities.',
      'Enterprises contracting with foreign counterparties face recurring legal challenges concerning conflict of laws, judicial jurisdiction, cross-border enforcement, and Iraqi customs and tax compliance.\n\nThis research examines the regulatory parameters safeguarding domestic enterprises and investors when structuring cross-border commercial agreements in alignment with Iraqi public policy and fiscal legislation.',
      'International Law',
      'Mohammed Khalil Mohammed',
      'Research & Studies Department — Law Hammer',
      JSON.stringify(['International Law', 'Commercial Contracts', 'Compliance']),
      computeSourceHash([seedResearch.title, seedResearch.abstract, seedResearch.content]),
      seedResearch.id
    );
  }

  // 6. Backfill EN fields for CMS Sections (hero & about)
  const heroSec = db.prepare("SELECT id, title_ar, subtitle_ar, body_ar, title_en FROM site_sections WHERE section_key = 'hero'").get() as any;
  if (heroSec && !heroSec.title_en) {
    db.prepare(`
      UPDATE site_sections SET
        title_en = ?, subtitle_en = ?, body_en = ?, config_json_en = ?,
        translation_status = 'published', en_published = 1, source_hash = ?
      WHERE id = ?
    `).run(
      'We Protect Your Legal Interests and Build the Stability of Your Business.',
      'LAW HAMMER — LEGAL & CONSULTANCY',
      'Integrated legal advisory and representation for corporations and individuals in the Republic of Iraq, combining legislative depth with practical commercial insight to mitigate risk and support continuity.',
      JSON.stringify({ primaryCta: 'Submit Legal Service Request', secondaryCta: 'Explore Practice Areas' }),
      computeSourceHash([heroSec.title_ar, heroSec.subtitle_ar, heroSec.body_ar]),
      heroSec.id
    );
  }

  const aboutSec = db.prepare("SELECT id, title_ar, subtitle_ar, body_ar, title_en FROM site_sections WHERE section_key = 'about'").get() as any;
  if (aboutSec && !aboutSec.title_en) {
    db.prepare(`
      UPDATE site_sections SET
        title_en = ?, subtitle_en = ?, body_en = ?, config_json_en = ?,
        translation_status = 'published', en_published = 1, source_hash = ?
      WHERE id = ?
    `).run(
      'About Our Firm & Institutional Methodology',
      'Precision, Integrity & Comprehensive Legal Protection',
      'Law Hammer is a specialized Iraqi law and legal consultancy firm serving corporations and individuals across the Republic of Iraq through preventive legal structuring, rigorous case assessment, and strict professional confidentiality.',
      JSON.stringify({
        vision: 'To be the trusted institutional legal counsel for enterprises and individuals safeguarding assets and business continuity.',
        mission: 'Delivering accurate, commercially grounded legal opinions and authoritative courtroom and regulatory representation.',
        coverage: 'Republic of Iraq',
      }),
      computeSourceHash([aboutSec.title_ar, aboutSec.subtitle_ar, aboutSec.body_ar]),
      aboutSec.id
    );
  }

  // 7. Backfill EN labels on Navigation Items
  const navEnMap: Record<string, string> = {
    '/': 'Home',
    '/services': 'Services',
    '/team': 'Team',
    '/library': 'Library',
    '/track': 'Track Request',
  };
  for (const [href, labelEn] of Object.entries(navEnMap)) {
    db.prepare("UPDATE navigation_items SET label_en = ? WHERE href = ? AND (label_en IS NULL OR label_en = '')").run(labelEn, href);
  }

  // 8. Backfill EN fields in Branding / SEO / Intro settings
  const brandingRow = db.prepare("SELECT id, setting_value FROM site_settings WHERE setting_key = 'branding'").get() as any;
  if (brandingRow) {
    try {
      const b = JSON.parse(brandingRow.setting_value);
      let changed = false;
      if (!b.addressEn) {
        b.addressEn = 'Baghdad — Republic of Iraq';
        changed = true;
      }
      if (!b.coverageNoteEn) {
        b.coverageNoteEn = 'Jurisdiction & Service Coverage: Republic of Iraq';
        changed = true;
      }
      if (changed) {
        db.prepare('UPDATE site_settings SET setting_value = ?, updated_at = ? WHERE id = ?').run(JSON.stringify(b), now, brandingRow.id);
      }
    } catch {
      // ignore
    }
  }

  const seoRow = db.prepare("SELECT id, setting_value FROM site_settings WHERE setting_key = 'seo'").get() as any;
  if (seoRow) {
    try {
      const s = JSON.parse(seoRow.setting_value);
      let changed = false;
      if (!s.defaultTitleEn) {
        s.defaultTitleEn = 'LAW HAMMER | Legal & Consultancy Firm in Iraq';
        changed = true;
      }
      if (!s.defaultDescriptionEn) {
        s.defaultDescriptionEn =
          'Institutional legal consultancy, corporate law, civil and criminal litigation, and governmental representation across the Republic of Iraq.';
        changed = true;
      }
      if (changed) {
        db.prepare('UPDATE site_settings SET setting_value = ?, updated_at = ? WHERE id = ?').run(JSON.stringify(s), now, seoRow.id);
      }
    } catch {
      // ignore
    }
  }

  const introRow = db.prepare("SELECT id, setting_value FROM site_settings WHERE setting_key = 'intro'").get() as any;
  if (introRow) {
    try {
      const i = JSON.parse(introRow.setting_value);
      if (!i.taglineEn) {
        i.taglineEn = 'Where Legal Precision Meets Institutional Trust.';
        db.prepare('UPDATE site_settings SET setting_value = ?, updated_at = ? WHERE id = ?').run(JSON.stringify(i), now, introRow.id);
      }
    } catch {
      // ignore
    }
  }

  // 9. Seed Iraqi Legal Terminology Glossary across all 10 required categories
  const glossaryCount = (db.prepare('SELECT COUNT(*) as c FROM legal_glossary WHERE deleted_at IS NULL').get() as { c: number }).c;
  if (glossaryCount === 0) {
    const glossStmt = db.prepare(`
      INSERT INTO legal_glossary (id, term_ar, term_en, explanation_ar, explanation_en, category, usage_notes, is_active, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `);
    const initialGlossary: Array<[string, string, string, string, string, string]> = [
      // Civil Law
      ['محكمة البداءة', 'Court of First Instance (Bada’a)', 'المحكمة المختصة بنظر الدعاوى المدنية والتجارية ابتداءً وفق قانون المرافعات العراقي.', 'Iraqi civil court of general first-instance jurisdiction.', 'Civil Law', 'Always translate محكمة البداءة as Court of First Instance (Bada’a) rather than Magistrates Court.'],
      ['محكمة التمييز الاتحادية', 'Federal Court of Cassation', 'أعلى هيئة قضائية اتحادية للطعن في الأحكام المدنية والجزائية.', 'Iraq’s highest federal appellate court of cassation.', 'Civil Law', 'Do not translate as Supreme Court in litigation context; use Federal Court of Cassation.'],
      ['القانون المدني العراقي', 'Iraqi Civil Code', 'القانون رقم (40) لسنة 1951 وتعديلاته.', 'Law No. 40 of 1951 as amended.', 'Civil Law', 'Use exact statute reference whenever cited.'],
      // Criminal Law
      ['قاضي التحقيق', 'Investigative Judge', 'القاضي المختص بإدارة التحقيق الابتدائي وفق أصول المحاكمات الجزائية.', 'Judicial officer overseeing preliminary criminal investigations under Iraqi law.', 'Criminal Law', 'Distinct from prosecutor; use Investigative Judge.'],
      ['محكمة الجنح', 'Misdemeanour Court', 'المحكمة المختصة بالنظر في الجنح والمخالفات.', 'Criminal court hearing misdemeanour offences.', 'Criminal Law', ''],
      ['محكمة الجنايات', 'Felony Court', 'المحكمة المختصة بنظر الجرائم الجنائية الكبرى.', 'Criminal court with jurisdiction over felony offences.', 'Criminal Law', ''],
      // Commercial Law
      ['الأوراق التجارية', 'Negotiable Instruments', 'السفتجة والكمبيالة والصك الخاضعة لقانون التجارة العراقي.', 'Bills of exchange, promissory notes, and cheques under Iraqi Commercial Law.', 'Commercial Law', ''],
      ['إنذار كاتب العدل', 'Notary Public Demand Notice', 'الإنذار الرسمي الموجه عبر دائرة كاتب العدل لإثبات الإعذار القانوني.', 'Official formal demand notice served through an Iraqi Notary Public.', 'Commercial Law', ''],
      // Corporate Law
      ['دائرة تسجيل الشركات', 'Companies Registrar Directorate', 'الجهة الرسمية التابعة لوزارة التجارة المسؤولة عن تأسيس وتسجيل الشركات.', 'Directorate at the Iraqi Ministry of Trade overseeing corporate registration.', 'Corporate Law', ''],
      ['المدير المفوض', 'Managing Director', 'الشخص المخول بإدارة الشركة المحدودة وتمثيلها قانونياً وفق قانون الشركات العراقي.', 'Statutory executive officer authorized to manage and represent an LLC under Iraqi law.', 'Corporate Law', 'Prefer Managing Director over CEO for Iraqi statutory filings.'],
      ['عقد التأسيس', 'Articles of Association', 'الوثيقة التأسيسية المنظمة لكيان الشركة ورأس مالها وأغراضها.', 'Constitutive charter establishing company structure, capital, and objects.', 'Corporate Law', ''],
      // Administrative Law
      ['محكمة القضاء الإداري', 'Administrative Court', 'المحكمة المختصة بنظر الطعون في القرارات الإدارية في العراق.', 'Court adjudicating judicial review of administrative decisions under the State Council.', 'Administrative Law', ''],
      ['مجلس الدولة', 'State Council', 'الهيئة العليا للاستشارات التشريعية والقضاء الإداري.', 'Highest body for administrative judiciary and legislative drafting.', 'Administrative Law', ''],
      // Labour Law
      ['الفصل التعسفي', 'Unfair Dismissal / Arbitrary Termination', 'إنهاء عقد العمل من قبل صاحب العمل دون مسوغ قانوني وفق قانون العمل العراقي.', 'Termination of employment without statutory justification under Iraqi Labour Law No. 37 of 2015.', 'Labour Law', ''],
      ['الضمان الاجتماعي', 'Social Security Directorate', 'الدائرة المعنية بتقاعد وضمان العمال.', 'Department of Retirement and Social Security for Workers.', 'Labour Law', ''],
      // Contracts and Agreements
      ['القوة القاهرة', 'Force Majeure', 'الحدث الخارجي غير المتوقع الذي يجعل تنفيذ الالتزام مستحيلاً.', 'Unforeseeable external event rendering contractual performance impossible.', 'Contracts and Agreements', ''],
      ['الشرط الجزائي', 'Liquidated Damages Clause', 'التعويض الاتفاقي المقدر مسبقاً عند الإخلال بالالتزام التعاقدي.', 'Pre-agreed contractual compensation for breach of obligation.', 'Contracts and Agreements', 'Avoid "penalty clause" where civil code treats it as pre-estimated damages.'],
      // Litigation and Legal Proceedings
      ['مديرية التنفيذ', 'Execution Directorate', 'الجهة القضائية التنفيذية المختصة بتنفيذ الأحكام والسندات المالية.', 'Judicial enforcement directorate executing court judgements and commercial deeds.', 'Litigation and Legal Proceedings', ''],
      ['اللائحة التمييزية', 'Cassation Petition / Appellate Brief', 'مذكرة الطعن المرفوعة إلى محكمة التمييز.', 'Written brief appealing a judgement before the Court of Cassation.', 'Litigation and Legal Proceedings', ''],
      ['الحجز الاحتياطي', 'Provisional Attachment', 'إجراء تحفظي لمنع المدين من التصرف بأمواله أثناء الدعوى.', 'Precautionary court order freezing debtor assets pending final judgement.', 'Litigation and Legal Proceedings', ''],
      // Tax and Customs
      ['الهيئة العامة للضرائب', 'General Commission for Taxes', 'الجهة الحكومية الاتحادية المختصة بالتحاسب الضريبي في العراق.', 'Federal tax authority administering income and corporate taxation in Iraq.', 'Tax and Customs', ''],
      ['الهيئة العامة للكمارك', 'General Authority of Customs', 'الجهة الاتحادية المشرفة على الإجراءات والرسوم الكمركية.', 'Federal customs authority regulating import/export clearance and tariffs.', 'Tax and Customs', ''],
      // Dispute Resolution
      ['التحكيم التجاري', 'Commercial Arbitration', 'وسيلة بديلة لفض المنازعات التجارية باتفاق الأطراف.', 'Binding private dispute resolution mechanism agreed contractually by commercial parties.', 'Dispute Resolution', ''],
      ['التسوية الودية', 'Amicable Settlement', 'حل النزاع بالتراضي وتوثيق الاتفاق لتفادي التقاضي.', 'Negotiated settlement deed resolving disputes prior to or during litigation.', 'Dispute Resolution', ''],
    ];

    for (const [termAr, termEn, expAr, expEn, cat, notes] of initialGlossary) {
      glossStmt.run(newId(), termAr, termEn, expAr, expEn, cat, notes, now, now);
    }
  }

  // 10. Idempotent cleanup: remove any legacy Kurdistan exclusion wording from live DB rows
  removeKurdistanExclusionFromDb(now);
}

function stripKurdistanExclusionText(input: string): string {
  return input
    .replace(/\s*\(\s*باستثناء\s+إقليم\s+(?:كوردستان|كردستان)\s*\)/g, '')
    .replace(/\s*باستثناء\s+إقليم\s+(?:كوردستان|كردستان)/g, '')
    .replace(/\s*\(\s*excluding\s+the\s+Kurdistan\s+Region\s*\)/gi, '')
    .replace(/\s*,?\s*excluding\s+the\s+Kurdistan\s+Region/gi, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([،.,؛:])/g, '$1')
    .trim();
}

function removeKurdistanExclusionFromDb(now: string) {
  const cleanTableColumns = (table: string, cols: string[]) => {
    const existingCols = new Set(
      (db.prepare(`PRAGMA table_info("${table}")`).all() as Array<{ name: string }>).map((c) => c.name)
    );
    const activeCols = cols.filter((c) => existingCols.has(c));
    if (activeCols.length === 0 || !existingCols.has('id')) return;

    const hasUpdatedAt = existingCols.has('updated_at');
    const rows = db.prepare(`SELECT id, ${activeCols.join(', ')} FROM "${table}"`).all() as Array<Record<string, any>>;
    for (const row of rows) {
      const updates: string[] = [];
      const values: any[] = [];
      for (const col of activeCols) {
        const val = row[col];
        if (typeof val === 'string' && /كوردستان|كردستان|excluding\s+the\s+Kurdistan/i.test(val)) {
          const cleaned = stripKurdistanExclusionText(val);
          if (cleaned !== val) {
            updates.push(`"${col}" = ?`);
            values.push(cleaned);
          }
        }
      }
      if (updates.length > 0) {
        if (hasUpdatedAt) {
          updates.push('"updated_at" = ?');
          values.push(now);
        }
        values.push(row.id);
        db.prepare(`UPDATE "${table}" SET ${updates.join(', ')} WHERE id = ?`).run(...values);
      }
    }
  };

  cleanTableColumns('site_settings', ['setting_value']);
  cleanTableColumns('site_sections', ['title_ar', 'title_en', 'subtitle_ar', 'subtitle_en', 'body_ar', 'body_en', 'config_json', 'config_json_en']);
  cleanTableColumns('services', [
    'title_ar',
    'title_en',
    'short_description',
    'short_description_en',
    'detailed_description',
    'detailed_description_en',
    'bullet_points',
    'bullet_points_en',
    'faqs',
    'faqs_en',
    'seo_title',
    'seo_title_en',
    'seo_description',
    'seo_description_en',
  ]);
  cleanTableColumns('site_pages', ['title_ar', 'title_en', 'subtitle_ar', 'subtitle_en', 'content_json', 'content_json_en', 'seo_title', 'seo_title_en', 'seo_description', 'seo_description_en']);
  cleanTableColumns('faqs', ['question_ar', 'question_en', 'answer_ar', 'answer_en']);
  cleanTableColumns('legal_cases', ['title', 'title_en', 'short_description', 'short_description_en', 'legal_issue', 'legal_issue_en', 'legal_handling', 'legal_handling_en', 'published_outcome', 'published_outcome_en']);
  cleanTableColumns('achievements', ['title', 'title_en', 'description', 'description_en']);
  cleanTableColumns('legal_articles', ['summary', 'summary_en', 'content', 'content_en']);
  cleanTableColumns('legal_research', ['abstract', 'abstract_en', 'content', 'content_en']);
  cleanTableColumns('legal_reports', ['summary', 'summary_en', 'content', 'content_en']);
}

// Data Access Helpers
export function getProfileByUsername(username: string) {
  return db.prepare('SELECT * FROM profiles WHERE username = ? AND deleted_at IS NULL').get(username) as any;
}

export function getProfileById(id: string) {
  return db.prepare('SELECT * FROM profiles WHERE id = ? AND deleted_at IS NULL').get(id) as any;
}

export function getRoleByProfileId(profileId: string): string | null {
  const row = db.prepare('SELECT role FROM user_roles WHERE profile_id = ?').get(profileId) as { role: string } | undefined;
  return row ? row.role : null;
}

export function getSessionById(sessionId: string) {
  return db.prepare('SELECT * FROM user_sessions WHERE id = ?').get(sessionId) as any;
}

export function createSession(params: {
  id: string;
  profileId: string;
  ipAddress?: string;
  userAgent?: string;
  deviceLabel?: string;
  mfaVerified: boolean;
  expiresAt: string;
}) {
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO user_sessions (id, profile_id, ip_address, user_agent, device_label, mfa_verified, last_seen_at, expires_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    params.id,
    params.profileId,
    params.ipAddress ?? null,
    params.userAgent ?? null,
    params.deviceLabel ?? null,
    params.mfaVerified ? 1 : 0,
    now,
    params.expiresAt,
    now
  );
}

export function touchSessionLastSeen(sessionId: string) {
  db.prepare('UPDATE user_sessions SET last_seen_at = ? WHERE id = ?').run(new Date().toISOString(), sessionId);
}

export function markSessionMfaVerified(sessionId: string) {
  const now = new Date().toISOString();
  db.prepare('UPDATE user_sessions SET mfa_verified = 1, last_seen_at = ? WHERE id = ?').run(now, sessionId);
}

export function revokeSession(sessionId: string) {
  db.prepare('UPDATE user_sessions SET revoked_at = ? WHERE id = ?').run(new Date().toISOString(), sessionId);
}

export function revokeOtherProfileSessions(profileId: string, keepSessionId: string) {
  db.prepare(
    'UPDATE user_sessions SET revoked_at = ? WHERE profile_id = ? AND id != ? AND revoked_at IS NULL'
  ).run(new Date().toISOString(), profileId, keepSessionId);
}

export function revokeAllProfileSessions(profileId: string) {
  db.prepare('UPDATE user_sessions SET revoked_at = ? WHERE profile_id = ? AND revoked_at IS NULL').run(
    new Date().toISOString(),
    profileId
  );
}

export function getActiveRecoveryCodeCount(profileId: string): number {
  const row = db
    .prepare(
      'SELECT COUNT(*) as c FROM mfa_recovery_codes WHERE profile_id = ? AND used_at IS NULL AND revoked_at IS NULL'
    )
    .get(profileId) as { c: number } | undefined;
  return row?.c ?? 0;
}

export function revokeAllRecoveryCodes(profileId: string): void {
  db.prepare(
    'UPDATE mfa_recovery_codes SET revoked_at = ? WHERE profile_id = ? AND revoked_at IS NULL AND used_at IS NULL'
  ).run(new Date().toISOString(), profileId);
}

export function recordAuditLog(entry: {
  actorProfileId?: string | null;
  actorUsername: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  ipAddress?: string;
  outcome: 'success' | 'denied' | 'error';
  details?: Record<string, unknown>;
}) {
  const id = newId();
  const createdAt = new Date().toISOString();
  db.prepare(`
    INSERT INTO audit_logs (id, actor_profile_id, actor_username, actor_role, action, entity_type, entity_id, ip_address, outcome, details, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    entry.actorProfileId ?? null,
    entry.actorUsername,
    entry.actorRole,
    entry.action,
    entry.entityType,
    entry.entityId ?? null,
    entry.ipAddress ?? null,
    entry.outcome,
    JSON.stringify(entry.details ?? {}),
    createdAt
  );

  // Best-effort async mirror to Supabase if configured
  const supa = getSupabaseAdmin();
  if (supa) {
    void supa.from('audit_logs').insert({
      id,
      actor_profile_id: entry.actorProfileId ?? null,
      actor_username: entry.actorUsername,
      actor_role: entry.actorRole,
      action: entry.action,
      entity_type: entry.entityType,
      entity_id: entry.entityId ?? null,
      ip_address: entry.ipAddress ?? null,
      outcome: entry.outcome,
      details: entry.details ?? {},
      created_at: createdAt,
    });
  }
}

export function createNotification(entry: {
  recipientProfileId?: string | null;
  targetRole?: string | null;
  title: string;
  message: string;
  category?: string;
  relatedEntityId?: string | null;
}) {
  db.prepare(`
    INSERT INTO notifications (id, recipient_profile_id, target_role, title, message, category, related_entity_id, is_read, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
  `).run(
    newId(),
    entry.recipientProfileId ?? null,
    entry.targetRole ?? null,
    entry.title,
    entry.message,
    entry.category ?? 'booking',
    entry.relatedEntityId ?? null,
    new Date().toISOString()
  );
}

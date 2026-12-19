import { Router } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { z } from 'zod';
import {
  db,
  newId,
  recordAuditLog,
  revokeAllProfileSessions,
  getProfileById,
  getRoleByProfileId,
} from '../db/database';
import { requireAuth, requireRoles, sanitizeText, isSafeHttpOrLocalUrl, AppRole } from '../security/middleware';
import { hashPassword, validateStrongPassword, signAttachmentToken, verifyAttachmentToken } from '../security/crypto';
import {
  BOOKING_STATUS_LABELS,
  GLOSSARY_CATEGORIES,
  canAssignRole,
  canTransitionWorkflow,
  computeSourceHash,
  slugifyArabicOrLatin,
  type BookingStatus,
  type TranslationStatus,
  type WorkflowStatus,
} from '../../src/lib/domain';
import {
  ENTITY_SPECS,
  generateLegalEnglishTranslation,
  type TranslatableEntityType,
} from '../services/translationService';
import {
  MAX_PORTRAIT_BYTES,
  buildStagedPreviewUrl,
  confirmAndPublishTeamPhoto,
  getStagedPhotoFilePath,
  inspectAndStageTeamPhotos,
} from '../services/photoMatcherService';

const router = Router();

const PUBLIC_UPLOAD_DIR = path.resolve(process.cwd(), 'uploads', 'public');
const PRIVATE_UPLOAD_DIR = path.resolve(process.cwd(), 'uploads', 'private');
for (const dir of [PUBLIC_UPLOAD_DIR, PRIVATE_UPLOAD_DIR]) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

const ALLOWED_PUBLIC_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'video/mp4',
  'video/webm',
  'application/pdf',
]);
const ALLOWED_PUBLIC_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.mp4', '.webm', '.pdf']);

const mediaUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_PUBLIC_MIMES.has(file.mimetype) || !ALLOWED_PUBLIC_EXTS.has(ext)) {
      return cb(new Error('صيغة الملف غير مسموحة. الصيغ المعتمدة: JPG, PNG, WebP, MP4, WebM, PDF.'));
    }
    cb(null, true);
  },
});

function parseJsonSafe<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string') return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

const portraitBatchUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_PORTRAIT_BYTES, files: 12 },
});

// Signed Attachment Download (No Auth Header needed when short-lived HMAC token is valid)
router.get('/attachments/download/:id', (req, res) => {
  const token = String(req.query.token || '');
  const verifiedId = verifyAttachmentToken(token);
  if (!verifiedId || verifiedId !== req.params.id) {
    return res.status(403).json({ error: 'رابط التنزيل منتهي الصلاحية أو غير مصرح به.' });
  }
  const att = db.prepare('SELECT * FROM request_attachments WHERE id = ?').get(verifiedId) as any;
  if (!att) return res.status(404).json({ error: 'المرفق غير موجود.' });

  const resolved = path.resolve(PRIVATE_UPLOAD_DIR, att.storage_path);
  if (!resolved.startsWith(PRIVATE_UPLOAD_DIR + path.sep) || !fs.existsSync(resolved)) {
    return res.status(404).json({ error: 'تعذر العثور على الملف.' });
  }

  res.setHeader('Content-Type', att.mime_type);
  res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(att.original_name)}"`);
  return res.sendFile(resolved);
});

// Signed Staged Team Photo Preview (Never exposed publicly without HMAC token)
router.get('/team/photos/:id/preview', (req, res) => {
  const token = String(req.query.token || '');
  const verifiedId = verifyAttachmentToken(token);
  if (!verifiedId || verifiedId !== req.params.id) {
    return res.status(403).json({ error: 'رابط المعاينة منتهي الصلاحية أو غير مصرح به.' });
  }
  const row = db
    .prepare('SELECT stored_filename, mime_type FROM team_photo_uploads WHERE id = ? AND is_discarded = 0')
    .get(verifiedId) as any;
  if (!row) return res.status(404).json({ error: 'الصورة غير موجودة.' });
  const filePath = getStagedPhotoFilePath(row.stored_filename);
  if (!filePath) return res.status(404).json({ error: 'ملف المعاينة غير متوفر.' });
  res.setHeader('Content-Type', row.mime_type || 'image/jpeg');
  return res.sendFile(filePath);
});

// All routes below require authentication
router.use(requireAuth);

// --- Dashboard Overview & Analytics ---
router.get('/overview', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN'), (req, res) => {
  const days = Math.min(Math.max(Number(req.query.days) || 30, 1), 365);
  const sinceIso = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
  const todayStart = new Date();
  todayStart.setUTCHours(0, 0, 0, 0);
  const weekStart = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const monthStart = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const liveCutoff = new Date(Date.now() - 5 * 60 * 1000).toISOString();

  const totalVisitors = (db.prepare('SELECT COUNT(DISTINCT anonymous_visitor_id) as c FROM visitor_sessions').get() as any).c;
  const visitorsToday = (db.prepare('SELECT COUNT(DISTINCT anonymous_visitor_id) as c FROM visitor_sessions WHERE started_at >= ?').get(todayStart.toISOString()) as any).c;
  const visitorsWeek = (db.prepare('SELECT COUNT(DISTINCT anonymous_visitor_id) as c FROM visitor_sessions WHERE started_at >= ?').get(weekStart) as any).c;
  const visitorsMonth = (db.prepare('SELECT COUNT(DISTINCT anonymous_visitor_id) as c FROM visitor_sessions WHERE started_at >= ?').get(monthStart) as any).c;
  const liveVisitors = (db.prepare('SELECT COUNT(DISTINCT anonymous_visitor_id) as c FROM visitor_sessions WHERE last_seen_at >= ?').get(liveCutoff) as any).c;
  const returningVisitors = (db.prepare('SELECT COUNT(*) as c FROM visitor_sessions WHERE is_returning = 1 AND started_at >= ?').get(sinceIso) as any).c;

  const consultationsCount = (db.prepare('SELECT COUNT(*) as c FROM consultation_requests WHERE deleted_at IS NULL').get() as any).c;
  const bookingsCount = (db.prepare('SELECT COUNT(*) as c FROM bookings WHERE deleted_at IS NULL').get() as any).c;
  const newRequests =
    (db.prepare("SELECT COUNT(*) as c FROM bookings WHERE status = 'new' AND deleted_at IS NULL").get() as any).c +
    (db.prepare("SELECT COUNT(*) as c FROM consultation_requests WHERE status = 'new' AND deleted_at IS NULL").get() as any).c;
  const activeRequests =
    (db.prepare("SELECT COUNT(*) as c FROM bookings WHERE status IN ('under_review','contacted','consultation_scheduled','awaiting_info','in_progress','accepted','scheduled') AND deleted_at IS NULL").get() as any).c +
    (db.prepare("SELECT COUNT(*) as c FROM consultation_requests WHERE status IN ('under_review','contacted','consultation_scheduled','awaiting_info','in_progress','accepted','scheduled') AND deleted_at IS NULL").get() as any).c;

  const publishedArticles = (db.prepare("SELECT COUNT(*) as c FROM legal_articles WHERE workflow_status = 'published' AND deleted_at IS NULL").get() as any).c;
  const teamCount = (db.prepare('SELECT COUNT(*) as c FROM team_members WHERE deleted_at IS NULL').get() as any).c;
  const libraryVisits = (db.prepare("SELECT COUNT(*) as c FROM visitor_events WHERE page_path LIKE '/library%' AND created_at >= ?").get(sinceIso) as any).c;

  const topServices = db.prepare('SELECT id, slug, title_ar, view_count FROM services WHERE deleted_at IS NULL ORDER BY view_count DESC LIMIT 6').all();
  const topPages = db.prepare("SELECT page_path, COUNT(*) as views FROM visitor_events WHERE event_type = 'page_view' AND created_at >= ? GROUP BY page_path ORDER BY views DESC LIMIT 8").all(sinceIso);
  const trafficSources = db.prepare('SELECT COALESCE(referrer_source, \'direct\') as source, COUNT(*) as visits FROM visitor_sessions WHERE started_at >= ? GROUP BY source ORDER BY visits DESC LIMIT 8').all(sinceIso);
  const devices = db.prepare('SELECT device_type as name, COUNT(*) as count FROM visitor_sessions WHERE started_at >= ? GROUP BY device_type').all(sinceIso);
  const osBreakdown = db.prepare('SELECT os_name as name, COUNT(*) as count FROM visitor_sessions WHERE started_at >= ? GROUP BY os_name').all(sinceIso);
  const browsers = db.prepare('SELECT browser_name as name, COUNT(*) as count FROM visitor_sessions WHERE started_at >= ? GROUP BY browser_name').all(sinceIso);
  const geo = db.prepare('SELECT country, region, COUNT(*) as count FROM visitor_sessions WHERE started_at >= ? GROUP BY country, region ORDER BY count DESC LIMIT 12').all(sinceIso);
  const clicks = db.prepare("SELECT event_type, target_label, COUNT(*) as count FROM visitor_events WHERE event_type <> 'page_view' AND created_at >= ? GROUP BY event_type, target_label ORDER BY count DESC LIMIT 15").all(sinceIso);
  const dailySeries = db.prepare("SELECT substr(started_at, 1, 10) as day, COUNT(*) as sessions, SUM(page_views) as views FROM visitor_sessions WHERE started_at >= ? GROUP BY day ORDER BY day ASC").all(sinceIso);

  const notifications = db.prepare('SELECT * FROM notifications ORDER BY created_at DESC LIMIT 20').all();

  res.json({
    kpis: {
      totalVisitors,
      visitorsToday,
      visitorsWeek,
      visitorsMonth,
      liveVisitors,
      returningVisitors,
      consultationsCount,
      bookingsCount,
      newRequests,
      activeRequests,
      publishedArticles,
      teamCount,
      libraryVisits,
    },
    charts: {
      topServices,
      topPages,
      trafficSources,
      devices,
      osBreakdown,
      browsers,
      geo,
      clicks,
      dailySeries,
    },
    notifications,
  });
});

function hydrateBookingRow(b: any) {
  const atts = (
    db.prepare('SELECT id, original_name, mime_type, size_bytes, created_at FROM request_attachments WHERE booking_id = ?').all(b.id) as any[]
  ).map((a) => ({
    ...a,
    downloadUrl: `/api/admin/attachments/download/${a.id}?token=${signAttachmentToken(a.id)}`,
  }));
  return {
    ...b,
    applicant_details: parseJsonSafe(b.applicant_details, {}),
    issue_details: parseJsonSafe(b.issue_details, {}),
    case_details: parseJsonSafe(b.case_details, {}),
    follow_up_logs: parseJsonSafe(b.follow_up_logs, []),
    status_history: parseJsonSafe(b.status_history, []),
    attachments: atts,
  };
}

function getLawyerTeamMemberId(profileId: string): string | null {
  const tm = db
    .prepare('SELECT id FROM team_members WHERE profile_id = ? AND deleted_at IS NULL')
    .get(profileId) as { id: string } | undefined;
  return tm?.id ?? null;
}

// --- Bookings, Legal Service Requests & Consultations Management (Strict Lawyer Scoping) ---
router.get('/requests', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'LAWYER'), (req, res) => {
  const isLawyer = req.authUser!.role === 'LAWYER';
  if (isLawyer) {
    const teamMemberId = getLawyerTeamMemberId(req.authUser!.profileId);
    if (!teamMemberId) {
      return res.json({ bookings: [], consultations: [] });
    }
    const assignedBookings = (
      db
        .prepare('SELECT * FROM bookings WHERE assigned_lawyer_id = ? AND deleted_at IS NULL ORDER BY created_at DESC')
        .all(teamMemberId) as any[]
    ).map(hydrateBookingRow);
    return res.json({ bookings: assignedBookings, consultations: [] });
  }

  const bookings = (
    db.prepare('SELECT * FROM bookings WHERE deleted_at IS NULL ORDER BY created_at DESC').all() as any[]
  ).map(hydrateBookingRow);

  const consultations = db
    .prepare('SELECT * FROM consultation_requests WHERE deleted_at IS NULL ORDER BY created_at DESC')
    .all();

  res.json({ bookings, consultations });
});

router.patch('/bookings/:id', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'LAWYER'), (req, res) => {
  const booking = db.prepare('SELECT * FROM bookings WHERE id = ? AND deleted_at IS NULL').get(req.params.id) as any;
  if (!booking) return res.status(404).json({ error: 'الطلب غير موجود.' });

  const isLawyer = req.authUser!.role === 'LAWYER';
  if (isLawyer) {
    const teamMemberId = getLawyerTeamMemberId(req.authUser!.profileId);
    if (!teamMemberId || booking.assigned_lawyer_id !== teamMemberId) {
      return res.status(403).json({ error: 'غير مصرح لك بالوصول إلى طلب غير مسند إليك.' });
    }
  }

  const requestedStatus = sanitizeText(req.body?.status || booking.status, 32) as BookingStatus;
  if (!(requestedStatus in BOOKING_STATUS_LABELS)) {
    return res.status(400).json({ error: 'حالة الطلب غير صالحة.' });
  }

  const internalNotes = req.body?.internalNotes !== undefined ? sanitizeText(req.body.internalNotes, 3000) : booking.internal_notes;
  const scheduledReviewAt =
    req.body?.scheduledReviewAt !== undefined
      ? sanitizeText(req.body.scheduledReviewAt, 40) || null
      : booking.scheduled_review_at;

  // Only management roles can assign/reassign lawyers
  const assignedLawyerId =
    !isLawyer && req.body?.assignedLawyerId !== undefined ? req.body.assignedLawyerId || null : booking.assigned_lawyer_id;

  const now = new Date().toISOString();
  const history = parseJsonSafe<any[]>(booking.status_history, []);
  if (requestedStatus !== booking.status) {
    history.push({
      status: requestedStatus,
      changedAt: now,
      changedBy: req.authUser!.username,
      note: sanitizeText(req.body?.statusNote || '', 300),
    });
  }

  const followUpLogs = parseJsonSafe<any[]>(booking.follow_up_logs, []);
  const followUpText = sanitizeText(req.body?.followUpAction || '', 500);
  if (followUpText) {
    followUpLogs.unshift({
      id: newId(),
      actionText: followUpText,
      createdBy: req.authUser!.fullName || req.authUser!.username,
      createdAt: now,
    });
  }

  db.prepare(`
    UPDATE bookings
    SET status = ?, internal_notes = ?, assigned_lawyer_id = ?, scheduled_review_at = ?, status_history = ?, follow_up_logs = ?, updated_at = ?
    WHERE id = ?
  `).run(
    requestedStatus,
    internalNotes,
    assignedLawyerId,
    scheduledReviewAt,
    JSON.stringify(history),
    JSON.stringify(followUpLogs),
    now,
    booking.id
  );

  recordAuditLog({
    actorProfileId: req.authUser!.profileId,
    actorUsername: req.authUser!.username,
    actorRole: req.authUser!.role,
    action: 'BOOKING_UPDATED',
    entityType: 'bookings',
    entityId: booking.id,
    ipAddress: req.ip,
    outcome: 'success',
    details: { status: requestedStatus, assignedLawyerId, hasFollowUp: Boolean(followUpText) },
  });

  res.json({ ok: true });
});

router.patch('/consultations/:id', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN'), (req, res) => {
  const item = db.prepare('SELECT * FROM consultation_requests WHERE id = ? AND deleted_at IS NULL').get(req.params.id) as any;
  if (!item) return res.status(404).json({ error: 'الاستشارة غير موجودة.' });

  const nextStatus = sanitizeText(req.body?.status || item.status, 32);
  const internalNotes = req.body?.internalNotes !== undefined ? sanitizeText(req.body.internalNotes, 2000) : item.internal_notes;
  db.prepare('UPDATE consultation_requests SET status = ?, internal_notes = ?, updated_at = ? WHERE id = ?').run(
    nextStatus,
    internalNotes,
    new Date().toISOString(),
    item.id
  );

  recordAuditLog({
    actorProfileId: req.authUser!.profileId,
    actorUsername: req.authUser!.username,
    actorRole: req.authUser!.role,
    action: 'CONSULTATION_UPDATED',
    entityType: 'consultation_requests',
    entityId: item.id,
    ipAddress: req.ip,
    outcome: 'success',
    details: { status: nextStatus },
  });

  res.json({ ok: true });
});

router.get('/email-logs', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN'), (_req, res) => {
  const rows = db.prepare('SELECT * FROM email_logs ORDER BY created_at DESC LIMIT 100').all();
  res.json(rows);
});

// --- Services CRUD ---
router.get('/services', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN'), (_req, res) => {
  const rows = (db.prepare('SELECT * FROM services WHERE deleted_at IS NULL ORDER BY display_order ASC').all() as any[]).map((s) => ({
    ...s,
    bullet_points: parseJsonSafe(s.bullet_points, []),
    bullet_points_en: parseJsonSafe(s.bullet_points_en, []),
    gallery_urls: parseJsonSafe(s.gallery_urls, []),
    faqs: parseJsonSafe(s.faqs, []),
    faqs_en: parseJsonSafe(s.faqs_en, []),
    allowed_lawsuit_types: parseJsonSafe(s.allowed_lawsuit_types, []),
    allowed_lawsuit_types_en: parseJsonSafe(s.allowed_lawsuit_types_en, []),
  }));
  res.json(rows);
});

router.post('/services', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN'), (req, res) => {
  const title = sanitizeText(req.body?.title_ar, 160);
  if (!title) return res.status(400).json({ error: 'اسم الخدمة مطلوب.' });
  const id = newId();
  const slug = sanitizeText(req.body?.slug || slugifyArabicOrLatin(title), 120);
  const now = new Date().toISOString();
  const maxOrder = (db.prepare('SELECT COALESCE(MAX(display_order), 0) as m FROM services').get() as any).m;
  const bullets = Array.isArray(req.body?.bullet_points) ? req.body.bullet_points.map((x: string) => sanitizeText(x, 300)) : [];
  const shortDesc = sanitizeText(req.body?.short_description, 400);
  const detailedDesc = sanitizeText(req.body?.detailed_description, 4000);
  const specialty = sanitizeText(req.body?.legal_specialty || 'الاستشارات القانونية للشركات', 120);
  const srcHash = computeSourceHash([title, shortDesc, detailedDesc, bullets, specialty]);

  db.prepare(`
    INSERT INTO services (id, slug, title_ar, short_description, detailed_description, bullet_points, legal_specialty, cover_image_url, icon_name, faqs, allowed_lawsuit_types, seo_title, seo_description, display_order, is_published, translation_status, source_hash, created_at, updated_at, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'not_created', ?, ?, ?, ?)
  `).run(
    id,
    slug,
    title,
    shortDesc,
    detailedDesc,
    JSON.stringify(bullets),
    specialty,
    isSafeHttpOrLocalUrl(req.body?.cover_image_url) ? req.body?.cover_image_url || null : null,
    sanitizeText(req.body?.icon_name || 'Scale', 40),
    JSON.stringify(Array.isArray(req.body?.faqs) ? req.body.faqs : []),
    JSON.stringify(Array.isArray(req.body?.allowed_lawsuit_types) ? req.body.allowed_lawsuit_types.map((x: string) => sanitizeText(x, 120)) : []),
    sanitizeText(req.body?.seo_title || title, 160),
    sanitizeText(req.body?.seo_description || req.body?.short_description || '', 300),
    Number(req.body?.display_order) || maxOrder + 1,
    req.body?.is_published === false || req.body?.is_published === 0 ? 0 : 1,
    srcHash,
    now,
    now,
    req.authUser!.profileId
  );

  recordAuditLog({
    actorProfileId: req.authUser!.profileId,
    actorUsername: req.authUser!.username,
    actorRole: req.authUser!.role,
    action: 'SERVICE_CREATED',
    entityType: 'services',
    entityId: id,
    ipAddress: req.ip,
    outcome: 'success',
  });
  res.status(201).json({ id });
});

router.put('/services/:id', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN'), (req, res) => {
  const existing = db.prepare('SELECT * FROM services WHERE id = ? AND deleted_at IS NULL').get(req.params.id) as any;
  if (!existing) return res.status(404).json({ error: 'الخدمة غير موجودة.' });

  const now = new Date().toISOString();
  const titleAr = sanitizeText(req.body?.title_ar, 160);
  const shortDesc = sanitizeText(req.body?.short_description, 400);
  const detailedDesc = sanitizeText(req.body?.detailed_description, 4000);
  const bullets = Array.isArray(req.body?.bullet_points) ? req.body.bullet_points.map((x: string) => sanitizeText(x, 300)) : [];
  const specialty = sanitizeText(req.body?.legal_specialty, 120);
  const newHash = computeSourceHash([titleAr, shortDesc, detailedDesc, bullets, specialty]);
  const hasEn = Boolean(existing.title_en);
  const nextTransStatus =
    hasEn && existing.source_hash && existing.source_hash !== newHash
      ? 'needs_update'
      : existing.translation_status || 'not_created';

  db.prepare(`
    UPDATE services SET title_ar = ?, short_description = ?, detailed_description = ?, bullet_points = ?, legal_specialty = ?, cover_image_url = ?, icon_name = ?, faqs = ?, allowed_lawsuit_types = ?, seo_title = ?, seo_description = ?, display_order = ?, is_published = ?, translation_status = ?, source_hash = ?, updated_at = ?, updated_by = ?
    WHERE id = ?
  `).run(
    titleAr,
    shortDesc,
    detailedDesc,
    JSON.stringify(bullets),
    specialty,
    isSafeHttpOrLocalUrl(req.body?.cover_image_url) ? req.body?.cover_image_url || null : null,
    sanitizeText(req.body?.icon_name || 'Scale', 40),
    JSON.stringify(Array.isArray(req.body?.faqs) ? req.body.faqs : []),
    JSON.stringify(Array.isArray(req.body?.allowed_lawsuit_types) ? req.body.allowed_lawsuit_types.map((x: string) => sanitizeText(x, 120)) : []),
    sanitizeText(req.body?.seo_title, 160),
    sanitizeText(req.body?.seo_description, 300),
    Number(req.body?.display_order) || 1,
    req.body?.is_published ? 1 : 0,
    nextTransStatus,
    newHash,
    now,
    req.authUser!.profileId,
    req.params.id
  );

  recordAuditLog({
    actorProfileId: req.authUser!.profileId,
    actorUsername: req.authUser!.username,
    actorRole: req.authUser!.role,
    action: 'SERVICE_UPDATED',
    entityType: 'services',
    entityId: req.params.id,
    ipAddress: req.ip,
    outcome: 'success',
    details: { translationStatus: nextTransStatus },
  });
  res.json({ ok: true, translation_status: nextTransStatus });
});

router.delete('/services/:id', requireRoles('SUPER_ADMIN', 'DIRECTOR'), (req, res) => {
  db.prepare('UPDATE services SET deleted_at = ? WHERE id = ?').run(new Date().toISOString(), req.params.id);
  recordAuditLog({
    actorProfileId: req.authUser!.profileId,
    actorUsername: req.authUser!.username,
    actorRole: req.authUser!.role,
    action: 'SERVICE_DELETED',
    entityType: 'services',
    entityId: req.params.id,
    ipAddress: req.ip,
    outcome: 'success',
  });
  res.json({ ok: true });
});

// --- CMS Sections, Settings, Pages & Navigation ---
router.get('/cms', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN'), (_req, res) => {
  const sections = (db.prepare('SELECT * FROM site_sections ORDER BY display_order ASC').all() as any[]).map((s) => ({
    ...s,
    config_json: parseJsonSafe(s.config_json, {}),
    config_json_en: parseJsonSafe(s.config_json_en, {}),
  }));
  const settingsRows = db.prepare('SELECT setting_key, setting_value FROM site_settings').all() as any[];
  const settings: Record<string, any> = {};
  for (const r of settingsRows) settings[r.setting_key] = parseJsonSafe(r.setting_value, {});
  const navigation = db.prepare('SELECT * FROM navigation_items ORDER BY display_order ASC').all();
  const pages = (db.prepare('SELECT * FROM site_pages WHERE deleted_at IS NULL ORDER BY created_at DESC').all() as any[]).map((p) => ({
    ...p,
    content_json: parseJsonSafe(p.content_json, {}),
    content_json_en: parseJsonSafe(p.content_json_en, {}),
  }));
  res.json({ sections, settings, navigation, pages });
});

router.put('/cms/sections/:id', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN'), (req, res) => {
  const sec = db.prepare('SELECT * FROM site_sections WHERE id = ?').get(req.params.id) as any;
  if (!sec) return res.status(404).json({ error: 'القسم غير موجود.' });

  const titleAr = sanitizeText(req.body?.title_ar, 300);
  const subtitleAr = sanitizeText(req.body?.subtitle_ar, 300);
  const bodyAr = sanitizeText(req.body?.body_ar, 3000);
  const newHash = computeSourceHash([titleAr, subtitleAr, bodyAr]);
  const hasEn = Boolean(sec.title_en || sec.body_en);
  const nextTransStatus =
    hasEn && sec.source_hash && sec.source_hash !== newHash ? 'needs_update' : sec.translation_status || 'not_created';

  db.prepare(`
    UPDATE site_sections SET title_ar = ?, subtitle_ar = ?, body_ar = ?, media_url = ?, video_url = ?, mobile_video_url = ?, poster_url = ?, config_json = ?, display_order = ?, is_visible = ?, translation_status = ?, source_hash = ?, updated_at = ?
    WHERE id = ?
  `).run(
    titleAr,
    subtitleAr,
    bodyAr,
    isSafeHttpOrLocalUrl(req.body?.media_url) ? req.body?.media_url || '' : '',
    isSafeHttpOrLocalUrl(req.body?.video_url) ? req.body?.video_url || '' : '',
    isSafeHttpOrLocalUrl(req.body?.mobile_video_url) ? req.body?.mobile_video_url || '' : '',
    isSafeHttpOrLocalUrl(req.body?.poster_url) ? req.body?.poster_url || '' : '',
    JSON.stringify(req.body?.config_json || {}),
    Number(req.body?.display_order) || 1,
    req.body?.is_visible === false ? 0 : 1,
    nextTransStatus,
    newHash,
    new Date().toISOString(),
    req.params.id
  );

  recordAuditLog({
    actorProfileId: req.authUser!.profileId,
    actorUsername: req.authUser!.username,
    actorRole: req.authUser!.role,
    action: 'CMS_SECTION_UPDATED',
    entityType: 'site_sections',
    entityId: req.params.id,
    ipAddress: req.ip,
    outcome: 'success',
  });
  res.json({ ok: true, translation_status: nextTransStatus });
});

router.post('/cms/sections', requireRoles('SUPER_ADMIN', 'DIRECTOR'), (req, res) => {
  const id = newId();
  const now = new Date().toISOString();
  const key = sanitizeText(req.body?.section_key || `custom-${Date.now()}`, 80);
  db.prepare(`
    INSERT INTO site_sections (id, page_slug, section_key, title_ar, subtitle_ar, body_ar, media_url, video_url, mobile_video_url, poster_url, config_json, display_order, is_visible, created_at, updated_at)
    VALUES (?, 'home', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
  `).run(
    id,
    key,
    sanitizeText(req.body?.title_ar, 300),
    sanitizeText(req.body?.subtitle_ar, 300),
    sanitizeText(req.body?.body_ar, 3000),
    isSafeHttpOrLocalUrl(req.body?.media_url) ? req.body?.media_url || '' : '',
    isSafeHttpOrLocalUrl(req.body?.video_url) ? req.body?.video_url || '' : '',
    isSafeHttpOrLocalUrl(req.body?.mobile_video_url) ? req.body?.mobile_video_url || '' : '',
    isSafeHttpOrLocalUrl(req.body?.poster_url) ? req.body?.poster_url || '' : '',
    JSON.stringify(req.body?.config_json || {}),
    Number(req.body?.display_order) || 10,
    now,
    now
  );
  res.status(201).json({ id });
});

router.put('/cms/settings/:key', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN'), (req, res) => {
  const key = sanitizeText(req.params.key, 60);
  if (key === 'branding' && req.authUser!.role !== 'SUPER_ADMIN') {
    // Director can update contact details inside branding, Super Admin controls colors/domain/core identity
    const current = db.prepare('SELECT setting_value FROM site_settings WHERE setting_key = ?').get('branding') as any;
    const existing = current ? parseJsonSafe<Record<string, any>>(current.setting_value, {}) : {};
    const merged = {
      ...existing,
      phone: sanitizeText(req.body?.phone ?? existing.phone, 40),
      email: sanitizeText(req.body?.email ?? existing.email, 120),
      address: sanitizeText(req.body?.address ?? existing.address, 200),
      socialLinks: req.body?.socialLinks ?? existing.socialLinks,
    };
    db.prepare('UPDATE site_settings SET setting_value = ?, updated_at = ? WHERE setting_key = ?').run(
      JSON.stringify(merged),
      new Date().toISOString(),
      key
    );
  } else {
    db.prepare(`
      INSERT INTO site_settings (id, setting_key, setting_value, updated_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value, updated_at = excluded.updated_at
    `).run(newId(), key, JSON.stringify(req.body || {}), new Date().toISOString());
  }

  recordAuditLog({
    actorProfileId: req.authUser!.profileId,
    actorUsername: req.authUser!.username,
    actorRole: req.authUser!.role,
    action: 'SETTINGS_UPDATED',
    entityType: 'site_settings',
    entityId: key,
    ipAddress: req.ip,
    outcome: 'success',
  });
  res.json({ ok: true });
});

// --- Media Library Upload & Management ---
router.get('/media', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'LAWYER', 'EDITOR'), (_req, res) => {
  const rows = db.prepare('SELECT * FROM media_library WHERE deleted_at IS NULL ORDER BY created_at DESC').all();
  res.json(rows);
});

router.post('/media/upload', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'LAWYER', 'EDITOR'), mediaUpload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'يرجى اختيار ملف صالح للرفع.' });
  const ext = path.extname(req.file.originalname).toLowerCase();
  if (!ALLOWED_PUBLIC_EXTS.has(ext)) {
    return res.status(400).json({ error: 'امتداد الملف غير مسموح.' });
  }

  const storedName = `${crypto.randomUUID()}${ext}`;
  const targetPath = path.resolve(PUBLIC_UPLOAD_DIR, storedName);
  if (!targetPath.startsWith(PUBLIC_UPLOAD_DIR + path.sep)) {
    return res.status(400).json({ error: 'مسار غير صالح.' });
  }
  fs.writeFileSync(targetPath, req.file.buffer);

  const mediaType = req.file.mimetype.startsWith('video/')
    ? 'video'
    : req.file.mimetype === 'application/pdf'
      ? 'document'
      : 'image';

  const id = newId();
  const url = `/uploads/public/${storedName}`;
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO media_library (id, title, media_type, url, poster_url, mime_type, size_bytes, is_public, usage_slot, created_at, updated_at, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)
  `).run(
    id,
    sanitizeText(req.body?.title || req.file.originalname, 160),
    mediaType,
    url,
    isSafeHttpOrLocalUrl(req.body?.poster_url) ? req.body?.poster_url || '' : '',
    req.file.mimetype,
    req.file.size,
    sanitizeText(req.body?.usage_slot || 'general', 40),
    now,
    now,
    req.authUser!.profileId
  );

  recordAuditLog({
    actorProfileId: req.authUser!.profileId,
    actorUsername: req.authUser!.username,
    actorRole: req.authUser!.role,
    action: 'MEDIA_UPLOADED',
    entityType: 'media_library',
    entityId: id,
    ipAddress: req.ip,
    outcome: 'success',
    details: { mediaType, size: req.file.size },
  });

  res.status(201).json({ id, url, mediaType });
});

router.delete('/media/:id', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN'), (req, res) => {
  db.prepare('UPDATE media_library SET deleted_at = ? WHERE id = ?').run(new Date().toISOString(), req.params.id);
  res.json({ ok: true });
});

// --- Team Members Management & Portrait Upload Matcher ---
router.get('/team', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN'), (_req, res) => {
  const rows = (db.prepare('SELECT * FROM team_members WHERE deleted_at IS NULL ORDER BY display_order ASC').all() as any[]).map((m) => ({
    ...m,
    qualifications: parseJsonSafe(m.qualifications, []),
    qualifications_en: parseJsonSafe(m.qualifications_en, []),
    specializations: parseJsonSafe(m.specializations, []),
    specializations_en: parseJsonSafe(m.specializations_en, []),
    achievements_summary: parseJsonSafe(m.achievements_summary, []),
    achievements_summary_en: parseJsonSafe(m.achievements_summary_en, []),
    social_links: parseJsonSafe(m.social_links, {}),
  }));
  res.json(rows);
});

router.post('/team', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN'), (req, res) => {
  const fullName = sanitizeText(req.body?.full_name, 140);
  if (!fullName) return res.status(400).json({ error: 'الاسم الكامل مطلوب.' });
  const id = newId();
  const slug = sanitizeText(req.body?.slug || slugifyArabicOrLatin(fullName), 120);
  const now = new Date().toISOString();
  const quals = Array.isArray(req.body?.qualifications) ? req.body.qualifications : [];
  const specs = Array.isArray(req.body?.specializations) ? req.body.specializations : [];
  const jobTitle = sanitizeText(req.body?.job_title || 'محامٍ', 120);
  const bio = sanitizeText(req.body?.bio || '', 2000);
  const srcHash = computeSourceHash([fullName, jobTitle, quals, specs, bio]);

  db.prepare(`
    INSERT INTO team_members (id, slug, full_name, full_name_en, job_title, job_title_en, is_director, qualifications, qualifications_en, specializations, specializations_en, specialization_pending, bio, bio_en, photo_url, photo_approved, photo_status, display_order, is_published, translation_status, en_published, source_hash, created_at, updated_at, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'approved', ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    slug,
    fullName,
    sanitizeText(req.body?.full_name_en || '', 140),
    jobTitle,
    sanitizeText(req.body?.job_title_en || '', 120),
    req.body?.is_director ? 1 : 0,
    JSON.stringify(quals),
    JSON.stringify(Array.isArray(req.body?.qualifications_en) ? req.body.qualifications_en : []),
    JSON.stringify(specs),
    JSON.stringify(Array.isArray(req.body?.specializations_en) ? req.body.specializations_en : []),
    req.body?.specialization_pending ? 1 : 0,
    bio,
    sanitizeText(req.body?.bio_en || '', 2500),
    isSafeHttpOrLocalUrl(req.body?.photo_url) ? req.body?.photo_url || null : null,
    Number(req.body?.display_order) || 10,
    req.body?.is_published === false ? 0 : 1,
    req.body?.full_name_en ? 'draft' : 'not_created',
    req.body?.en_published ? 1 : 0,
    srcHash,
    now,
    now,
    req.authUser!.profileId
  );

  recordAuditLog({
    actorProfileId: req.authUser!.profileId,
    actorUsername: req.authUser!.username,
    actorRole: req.authUser!.role,
    action: 'TEAM_MEMBER_CREATED',
    entityType: 'team_members',
    entityId: id,
    ipAddress: req.ip,
    outcome: 'success',
  });
  res.status(201).json({ id });
});

router.put('/team/reorder', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN'), (req, res) => {
  const orderedIds = Array.isArray(req.body?.orderedIds) ? req.body.orderedIds : [];
  const now = new Date().toISOString();
  orderedIds.forEach((memberId: string, idx: number) => {
    db.prepare('UPDATE team_members SET display_order = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL').run(
      idx + 1,
      now,
      memberId
    );
  });
  res.json({ ok: true });
});

router.put('/team/:id', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN'), (req, res) => {
  const existing = db.prepare('SELECT * FROM team_members WHERE id = ? AND deleted_at IS NULL').get(req.params.id) as any;
  if (!existing) return res.status(404).json({ error: 'عضو الفريق غير موجود.' });

  const fullName = sanitizeText(req.body?.full_name ?? existing.full_name, 140);
  const jobTitle = sanitizeText(req.body?.job_title ?? existing.job_title, 120);
  const quals = Array.isArray(req.body?.qualifications) ? req.body.qualifications : parseJsonSafe(existing.qualifications, []);
  const specs = Array.isArray(req.body?.specializations) ? req.body.specializations : parseJsonSafe(existing.specializations, []);
  const bio = sanitizeText(req.body?.bio ?? existing.bio, 2000);
  const specPending =
    typeof req.body?.specialization_pending === 'boolean' || typeof req.body?.specialization_pending === 'number'
      ? req.body.specialization_pending ? 1 : 0
      : existing.specialization_pending;

  const newHash = computeSourceHash([fullName, jobTitle, quals, specPending ? [] : specs, bio]);
  const hasEn = Boolean(req.body?.full_name_en || existing.full_name_en);
  const nextTransStatus =
    hasEn && existing.source_hash && existing.source_hash !== newHash && req.body?.full_name_en === undefined
      ? 'needs_update'
      : req.body?.translation_status || existing.translation_status || 'not_created';

  db.prepare(`
    UPDATE team_members SET
      full_name = ?, full_name_en = ?, job_title = ?, job_title_en = ?,
      is_director = ?, qualifications = ?, qualifications_en = ?,
      specializations = ?, specializations_en = ?, specialization_pending = ?,
      bio = ?, bio_en = ?, photo_url = ?, display_order = ?, is_published = ?,
      translation_status = ?, en_published = ?, source_hash = ?,
      updated_at = ?, updated_by = ?
    WHERE id = ? AND deleted_at IS NULL
  `).run(
    fullName,
    sanitizeText(req.body?.full_name_en ?? existing.full_name_en ?? '', 140),
    jobTitle,
    sanitizeText(req.body?.job_title_en ?? existing.job_title_en ?? '', 120),
    req.body?.is_director !== undefined ? (req.body.is_director ? 1 : 0) : existing.is_director,
    JSON.stringify(quals),
    JSON.stringify(
      Array.isArray(req.body?.qualifications_en)
        ? req.body.qualifications_en
        : parseJsonSafe(existing.qualifications_en, [])
    ),
    JSON.stringify(specs),
    JSON.stringify(
      Array.isArray(req.body?.specializations_en)
        ? req.body.specializations_en
        : parseJsonSafe(existing.specializations_en, [])
    ),
    specPending,
    bio,
    sanitizeText(req.body?.bio_en ?? existing.bio_en ?? '', 2500),
    isSafeHttpOrLocalUrl(req.body?.photo_url) ? req.body?.photo_url || existing.photo_url : existing.photo_url,
    Number(req.body?.display_order) || existing.display_order || 1,
    req.body?.is_published === false || req.body?.is_published === 0 ? 0 : 1,
    nextTransStatus,
    req.body?.en_published !== undefined ? (req.body.en_published ? 1 : 0) : existing.en_published,
    newHash,
    new Date().toISOString(),
    req.authUser!.profileId,
    req.params.id
  );
  res.json({ ok: true, translation_status: nextTransStatus });
});

router.delete('/team/:id', requireRoles('SUPER_ADMIN', 'DIRECTOR'), (req, res) => {
  db.prepare('UPDATE team_members SET deleted_at = ? WHERE id = ?').run(new Date().toISOString(), req.params.id);
  res.json({ ok: true });
});

// Multi-file Team Portrait Upload & Matcher Pipeline (Staged until Director confirms)
router.get('/team/photos/pending', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN'), (_req, res) => {
  const rows = db
    .prepare(`
      SELECT u.*, m.full_name as suggested_member_name
      FROM team_photo_uploads u
      LEFT JOIN team_members m ON m.id = u.suggested_member_id
      WHERE u.is_discarded = 0 AND u.is_confirmed = 0
      ORDER BY u.created_at DESC
      LIMIT 40
    `)
    .all() as any[];

  res.json(
    rows.map((r) => ({
      uploadId: r.id,
      originalFilename: r.original_filename,
      mimeType: r.mime_type,
      sizeBytes: r.size_bytes,
      sha256Hash: r.sha256_hash,
      previewUrl: r.match_status === 'invalid_file' ? '' : buildStagedPreviewUrl(r.id),
      matchStatus: r.match_status,
      suggestedMemberId: r.suggested_member_id,
      suggestedMemberName: r.suggested_member_name || undefined,
      confirmedMemberId: r.confirmed_member_id,
      reasonAr: r.reason_ar,
      reasonEn: r.reason_en,
    }))
  );
});

router.post(
  '/team/photos/inspect',
  requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN'),
  portraitBatchUpload.array('photos', 12),
  async (req, res) => {
    const files = (req.files as Express.Multer.File[]) || [];
    if (files.length === 0) {
      return res.status(400).json({ error: 'يرجى اختيار صورة واحدة على الأقل للمعاينة والمطابقة.' });
    }
    const items = await inspectAndStageTeamPhotos({
      files,
      actorProfileId: req.authUser!.profileId,
      actorUsername: req.authUser!.username,
      actorRole: req.authUser!.role,
      ipAddress: req.ip,
    });
    res.status(201).json({ items });
  }
);

router.post('/team/photos/:id/confirm', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN'), async (req, res) => {
  const memberId = sanitizeText(req.body?.memberId || '', 80);
  if (!memberId) {
    return res.status(400).json({ error: 'يجب تحديد المحامي المستهدف لتأكيد اعتماد الصورة.' });
  }
  try {
    const out = await confirmAndPublishTeamPhoto({
      uploadId: req.params.id,
      memberId,
      actorProfileId: req.authUser!.profileId,
      actorUsername: req.authUser!.username,
      actorRole: req.authUser!.role,
      ipAddress: req.ip,
    });
    res.json({ ok: true, ...out });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'تعذر تأكيد ربط الصورة.' });
  }
});

router.delete('/team/photos/:id', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN'), (req, res) => {
  const row = db.prepare('SELECT stored_filename FROM team_photo_uploads WHERE id = ?').get(req.params.id) as any;
  if (row) {
    const fpath = getStagedPhotoFilePath(row.stored_filename);
    if (fpath && fs.existsSync(fpath)) {
      try {
        fs.unlinkSync(fpath);
      } catch {
        // ignore cleanup error
      }
    }
    db.prepare('UPDATE team_photo_uploads SET is_discarded = 1 WHERE id = ?').run(req.params.id);
  }
  res.json({ ok: true });
});

// --- Users & RBAC Accounts (Strict SUPER_ADMIN exclusivity) ---
router.get('/users', requireRoles('SUPER_ADMIN', 'DIRECTOR'), (_req, res) => {
  const rows = db
    .prepare(`
      SELECT p.id, p.username, p.full_name, p.email, p.is_active, p.can_publish_directly, p.must_change_password, p.mfa_enabled, p.last_login_at, p.created_at, ur.role,
             tm.id as team_member_id
      FROM profiles p
      JOIN user_roles ur ON ur.profile_id = p.id
      LEFT JOIN team_members tm ON tm.profile_id = p.id AND tm.deleted_at IS NULL
      WHERE p.deleted_at IS NULL
      ORDER BY p.created_at DESC
    `)
    .all();
  res.json(rows);
});

const createUserSchema = z.object({
  username: z.string().min(3).max(60),
  fullName: z.string().min(2).max(120),
  email: z.string().email().optional().or(z.literal('')),
  password: z.string().min(10).max(128),
  role: z.enum(['DIRECTOR', 'ADMIN', 'LAWYER', 'ACCOUNTANT', 'EDITOR']),
  canPublishDirectly: z.boolean().default(false),
  teamMemberId: z.string().optional().or(z.literal('')),
});

router.post('/users', requireRoles('SUPER_ADMIN', 'DIRECTOR'), (req, res) => {
  const parsed = createUserSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'بيانات الحساب غير صالحة أو أن الدور المختار غير مسموح.' });
  }

  const username = sanitizeText(parsed.data.username, 60).toLowerCase();
  if (!canAssignRole(req.authUser!.role, parsed.data.role as AppRole, username)) {
    return res.status(403).json({ error: 'غير مصرح لك بمنح هذا الدور الوظيفي.' });
  }

  const pwCheck = validateStrongPassword(parsed.data.password);
  if (!pwCheck.valid) return res.status(400).json({ error: pwCheck.message });

  const exists = db.prepare('SELECT id FROM profiles WHERE username = ?').get(username);
  if (exists) return res.status(409).json({ error: 'اسم المستخدم مستخدم مسبقاً.' });

  const profileId = newId();
  const now = new Date().toISOString();

  db.exec('BEGIN');
  try {
    db.prepare(`
      INSERT INTO profiles (id, username, full_name, email, password_hash, must_change_password, is_active, can_publish_directly, created_at, updated_at, created_by)
      VALUES (?, ?, ?, ?, ?, 1, 1, ?, ?, ?, ?)
    `).run(
      profileId,
      username,
      sanitizeText(parsed.data.fullName, 120),
      parsed.data.email || null,
      hashPassword(parsed.data.password),
      parsed.data.canPublishDirectly ? 1 : 0,
      now,
      now,
      req.authUser!.profileId
    );

    db.prepare(`
      INSERT INTO user_roles (id, profile_id, role, assigned_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(newId(), profileId, parsed.data.role, req.authUser!.profileId, now, now);

    if (parsed.data.teamMemberId) {
      db.prepare('UPDATE team_members SET profile_id = ? WHERE id = ?').run(profileId, parsed.data.teamMemberId);
    }

    db.exec('COMMIT');
  } catch {
    db.exec('ROLLBACK');
    return res.status(500).json({ error: 'تعذر إنشاء الحساب.' });
  }

  recordAuditLog({
    actorProfileId: req.authUser!.profileId,
    actorUsername: req.authUser!.username,
    actorRole: req.authUser!.role,
    action: 'USER_ACCOUNT_CREATED',
    entityType: 'profiles',
    entityId: profileId,
    ipAddress: req.ip,
    outcome: 'success',
    details: { username, role: parsed.data.role },
  });

  res.status(201).json({ id: profileId, username });
});

router.patch('/users/:id', requireRoles('SUPER_ADMIN', 'DIRECTOR'), (req, res) => {
  const target = getProfileById(req.params.id);
  if (!target) return res.status(404).json({ error: 'المستخدم غير موجود.' });
  const targetRole = getRoleByProfileId(target.id);

  if (target.username === 'abraz_superadmin' || targetRole === 'SUPER_ADMIN') {
    return res.status(403).json({ error: 'لا يمكن تعديل أو تعطيل حساب السوبر أدمن الحصري (ABRAZ).' });
  }

  const now = new Date().toISOString();
  if (typeof req.body?.is_active === 'boolean') {
    db.prepare('UPDATE profiles SET is_active = ?, updated_at = ? WHERE id = ?').run(req.body.is_active ? 1 : 0, now, target.id);
    if (!req.body.is_active) revokeAllProfileSessions(target.id);
  }
  if (typeof req.body?.can_publish_directly === 'boolean') {
    db.prepare('UPDATE profiles SET can_publish_directly = ?, updated_at = ? WHERE id = ?').run(
      req.body.can_publish_directly ? 1 : 0,
      now,
      target.id
    );
  }
  if (req.body?.role && canAssignRole(req.authUser!.role, req.body.role as AppRole, target.username)) {
    db.prepare('UPDATE user_roles SET role = ?, updated_at = ? WHERE profile_id = ?').run(req.body.role, now, target.id);
  }
  if (req.body?.resetPassword) {
    const pwCheck = validateStrongPassword(String(req.body.resetPassword));
    if (!pwCheck.valid) return res.status(400).json({ error: pwCheck.message });
    db.prepare('UPDATE profiles SET password_hash = ?, must_change_password = 1, updated_at = ? WHERE id = ?').run(
      hashPassword(String(req.body.resetPassword)),
      now,
      target.id
    );
    revokeAllProfileSessions(target.id);
  }

  recordAuditLog({
    actorProfileId: req.authUser!.profileId,
    actorUsername: req.authUser!.username,
    actorRole: req.authUser!.role,
    action: 'USER_ACCOUNT_UPDATED',
    entityType: 'profiles',
    entityId: target.id,
    ipAddress: req.ip,
    outcome: 'success',
  });
  res.json({ ok: true });
});

// --- Team Member Self-Profile & Editorial Content Portal ---
router.put('/my-profile', (req, res) => {
  const member = db.prepare('SELECT id FROM team_members WHERE profile_id = ? AND deleted_at IS NULL').get(req.authUser!.profileId) as
    | { id: string }
    | undefined;
  if (!member) return res.status(404).json({ error: 'لا يوجد ملف عضو مرتبط بهذا الحساب.' });

  db.prepare(`
    UPDATE team_members SET bio = ?, qualifications = ?, specializations = ?, photo_url = ?, updated_at = ?
    WHERE id = ?
  `).run(
    sanitizeText(req.body?.bio || '', 2000),
    JSON.stringify(Array.isArray(req.body?.qualifications) ? req.body.qualifications.map((x: string) => sanitizeText(x, 120)) : []),
    JSON.stringify(Array.isArray(req.body?.specializations) ? req.body.specializations.map((x: string) => sanitizeText(x, 120)) : []),
    isSafeHttpOrLocalUrl(req.body?.photo_url) ? req.body?.photo_url || null : null,
    new Date().toISOString(),
    member.id
  );
  res.json({ ok: true });
});

// Articles, Research & Reports (Scoped: team members see own only; admin/director sees all)
router.get('/editorial', (req, res) => {
  const isManager = ['SUPER_ADMIN', 'DIRECTOR', 'ADMIN'].includes(req.authUser!.role);
  const filterClause = isManager ? 'deleted_at IS NULL' : 'created_by = ? AND deleted_at IS NULL';
  const params = isManager ? [] : [req.authUser!.profileId];

  const articles = (db.prepare(`SELECT * FROM legal_articles WHERE ${filterClause} ORDER BY updated_at DESC`).all(...params) as any[]).map((a) => ({
    ...a,
    keywords: parseJsonSafe(a.keywords, []),
    keywords_en: parseJsonSafe(a.keywords_en, []),
    kind: 'article',
  }));
  const research = (db.prepare(`SELECT * FROM legal_research WHERE ${filterClause} ORDER BY updated_at DESC`).all(...params) as any[]).map((r) => ({
    ...r,
    keywords: parseJsonSafe(r.keywords, []),
    keywords_en: parseJsonSafe(r.keywords_en, []),
    kind: 'research',
  }));
  const reports = (db.prepare(`SELECT * FROM legal_reports WHERE ${filterClause} ORDER BY updated_at DESC`).all(...params) as any[]).map((rp) => ({
    ...rp,
    kind: 'report',
  }));

  res.json({ articles, research, reports });
});

router.post('/editorial/:kind', (req, res) => {
  const kind = req.params.kind;
  if (!['article', 'research', 'report'].includes(kind)) {
    return res.status(400).json({ error: 'نوع المحتوى غير مدعوم.' });
  }
  const title = sanitizeText(req.body?.title, 200);
  const content = sanitizeText(req.body?.content, 15000);
  if (!title || !content) return res.status(400).json({ error: 'العنوان والمحتوى مطلوبان.' });

  const requestedStatus = (req.body?.workflow_status || 'draft') as WorkflowStatus;
  const finalStatus: WorkflowStatus = canTransitionWorkflow(
    req.authUser!.role as AppRole,
    req.authUser!.canPublishDirectly,
    'draft',
    requestedStatus
  )
    ? requestedStatus
    : 'pending_review';

  const member = db.prepare('SELECT id, full_name FROM team_members WHERE profile_id = ?').get(req.authUser!.profileId) as any;
  const id = newId();
  const slug = `${slugifyArabicOrLatin(title)}-${id.slice(0, 6)}`;
  const now = new Date().toISOString();
  const publishedAt = finalStatus === 'published' ? now : null;
  const authorName = member?.full_name || req.authUser!.fullName;

  if (kind === 'article') {
    db.prepare(`
      INSERT INTO legal_articles (id, slug, title, summary, content, specialty, author_id, author_name, keywords, workflow_status, published_at, created_at, updated_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      slug,
      title,
      sanitizeText(req.body?.summary || '', 500),
      content,
      sanitizeText(req.body?.specialty || 'القانون المدني', 100),
      member?.id || null,
      authorName,
      JSON.stringify(Array.isArray(req.body?.keywords) ? req.body.keywords : []),
      finalStatus,
      publishedAt,
      now,
      now,
      req.authUser!.profileId
    );
  } else if (kind === 'research') {
    db.prepare(`
      INSERT INTO legal_research (id, slug, title, abstract, content, specialty, author_id, author_name, pdf_url, source_info, keywords, workflow_status, published_at, created_at, updated_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      slug,
      title,
      sanitizeText(req.body?.summary || '', 500),
      content,
      sanitizeText(req.body?.specialty || 'القانون الدولي', 100),
      member?.id || null,
      authorName,
      isSafeHttpOrLocalUrl(req.body?.pdf_url) ? req.body?.pdf_url || null : null,
      sanitizeText(req.body?.source_info || 'مطرقة القانون', 150),
      JSON.stringify(Array.isArray(req.body?.keywords) ? req.body.keywords : []),
      finalStatus,
      publishedAt,
      now,
      now,
      req.authUser!.profileId
    );
  } else {
    db.prepare(`
      INSERT INTO legal_reports (id, slug, title, summary, content, specialty, author_id, author_name, pdf_url, report_date, workflow_status, published_at, created_at, updated_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      slug,
      title,
      sanitizeText(req.body?.summary || '', 500),
      content,
      sanitizeText(req.body?.specialty || 'قانون الشركات والأعمال', 100),
      member?.id || null,
      authorName,
      isSafeHttpOrLocalUrl(req.body?.pdf_url) ? req.body?.pdf_url || null : null,
      now.slice(0, 10),
      finalStatus,
      publishedAt,
      now,
      now,
      req.authUser!.profileId
    );
  }

  recordAuditLog({
    actorProfileId: req.authUser!.profileId,
    actorUsername: req.authUser!.username,
    actorRole: req.authUser!.role,
    action: `EDITORIAL_${kind.toUpperCase()}_CREATED`,
    entityType: kind,
    entityId: id,
    ipAddress: req.ip,
    outcome: 'success',
    details: { status: finalStatus },
  });

  res.status(201).json({ id, workflow_status: finalStatus });
});

router.patch('/editorial/:kind/:id/status', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN'), (req, res) => {
  const tableMap: Record<string, string> = {
    article: 'legal_articles',
    research: 'legal_research',
    report: 'legal_reports',
  };
  const table = tableMap[req.params.kind];
  if (!table) return res.status(400).json({ error: 'نوع غير صالح.' });

  const nextStatus = sanitizeText(req.body?.workflow_status, 32) as WorkflowStatus;
  if (!['draft', 'pending_review', 'approved', 'published', 'archived'].includes(nextStatus)) {
    return res.status(400).json({ error: 'حالة غير صالحة.' });
  }
  const now = new Date().toISOString();
  const publishedAt = nextStatus === 'published' ? now : null;
  db.prepare(`UPDATE ${table} SET workflow_status = ?, review_notes = ?, published_at = COALESCE(?, published_at), updated_at = ?, updated_by = ? WHERE id = ?`).run(
    nextStatus,
    sanitizeText(req.body?.review_notes || '', 500),
    publishedAt,
    now,
    req.authUser!.profileId,
    req.params.id
  );
  res.json({ ok: true });
});

// --- Legal Library, Cases & Achievements CRUD ---
router.post('/library', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN'), (req, res) => {
  const title = sanitizeText(req.body?.title, 200);
  if (!title) return res.status(400).json({ error: 'العنوان مطلوب.' });
  const id = newId();
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO legal_library (id, category_id, slug, title, description, document_type, specialty, source_info, published_year, published_date, file_url, allow_download, keywords, is_published, created_at, updated_at, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
  `).run(
    id,
    req.body?.category_id || null,
    `${slugifyArabicOrLatin(title)}-${id.slice(0, 6)}`,
    title,
    sanitizeText(req.body?.description || '', 1500),
    sanitizeText(req.body?.document_type || 'وثيقة قانونية', 80),
    sanitizeText(req.body?.specialty || 'القانون المدني', 80),
    sanitizeText(req.body?.source_info || 'مطرقة القانون', 150),
    sanitizeText(req.body?.published_year || String(new Date().getFullYear()), 10),
    sanitizeText(req.body?.published_date || now.slice(0, 10), 20),
    isSafeHttpOrLocalUrl(req.body?.file_url) ? req.body?.file_url || null : null,
    req.body?.allow_download ? 1 : 0,
    JSON.stringify(Array.isArray(req.body?.keywords) ? req.body.keywords : []),
    now,
    now,
    req.authUser!.profileId
  );
  res.status(201).json({ id });
});

router.delete('/library/:id', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN'), (req, res) => {
  db.prepare('UPDATE legal_library SET deleted_at = ? WHERE id = ?').run(new Date().toISOString(), req.params.id);
  res.json({ ok: true });
});

router.post('/cases', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN'), (req, res) => {
  if (!req.body?.is_anonymized_verified) {
    return res.status(400).json({ error: 'يجب تأكيد إخفاء أسماء الأطراف والمعلومات السرية قبل النشر.' });
  }
  const title = sanitizeText(req.body?.title, 200);
  if (!title) return res.status(400).json({ error: 'عنوان القضية مطلوب.' });
  const id = newId();
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO legal_cases (id, slug, title, category, short_description, legal_issue, legal_handling, published_outcome, case_date, is_anonymized_verified, is_published, created_at, updated_at, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?, ?, ?)
  `).run(
    id,
    `${slugifyArabicOrLatin(title)}-${id.slice(0, 6)}`,
    title,
    sanitizeText(req.body?.category || 'قضايا مدنية', 80),
    sanitizeText(req.body?.short_description || '', 500),
    sanitizeText(req.body?.legal_issue || '', 2000),
    sanitizeText(req.body?.legal_handling || '', 2000),
    sanitizeText(req.body?.published_outcome || '', 1000),
    sanitizeText(req.body?.case_date || now.slice(0, 10), 20),
    now,
    now,
    req.authUser!.profileId
  );
  res.status(201).json({ id });
});

router.delete('/cases/:id', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN'), (req, res) => {
  db.prepare('UPDATE legal_cases SET deleted_at = ? WHERE id = ?').run(new Date().toISOString(), req.params.id);
  res.json({ ok: true });
});

router.post('/achievements', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN'), (req, res) => {
  const title = sanitizeText(req.body?.title, 200);
  if (!title) return res.status(400).json({ error: 'العنوان مطلوب.' });
  const id = newId();
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO achievements (id, title, description, achievement_date, category, image_url, document_url, display_order, is_published, created_at, updated_at, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
  `).run(
    id,
    title,
    sanitizeText(req.body?.description || '', 2000),
    sanitizeText(req.body?.achievement_date || now.slice(0, 10), 20),
    sanitizeText(req.body?.category || 'institutional', 60),
    isSafeHttpOrLocalUrl(req.body?.image_url) ? req.body?.image_url || null : null,
    isSafeHttpOrLocalUrl(req.body?.document_url) ? req.body?.document_url || null : null,
    Number(req.body?.display_order) || 1,
    now,
    now,
    req.authUser!.profileId
  );
  res.status(201).json({ id });
});

router.delete('/achievements/:id', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN'), (req, res) => {
  db.prepare('UPDATE achievements SET deleted_at = ? WHERE id = ?').run(new Date().toISOString(), req.params.id);
  res.json({ ok: true });
});

router.get('/library', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'EDITOR'), (_req, res) => {
  const rows = (
    db.prepare(`
      SELECT l.*, c.name_ar as category_name, c.name_en as category_name_en
      FROM legal_library l
      LEFT JOIN library_categories c ON c.id = l.category_id
      WHERE l.deleted_at IS NULL
      ORDER BY l.created_at DESC
    `).all() as any[]
  ).map((r) => ({
    ...r,
    keywords: parseJsonSafe(r.keywords, []),
    keywords_en: parseJsonSafe(r.keywords_en, []),
  }));
  res.json(rows);
});

router.get('/cases', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN'), (_req, res) => {
  const rows = (db.prepare('SELECT * FROM legal_cases WHERE deleted_at IS NULL ORDER BY created_at DESC').all() as any[]).map((c) => ({
    ...c,
    attachments: parseJsonSafe(c.attachments, []),
  }));
  res.json(rows);
});

router.get('/achievements', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN'), (_req, res) => {
  const rows = db.prepare('SELECT * FROM achievements WHERE deleted_at IS NULL ORDER BY display_order ASC, created_at DESC').all();
  res.json(rows);
});

router.put('/editorial/:kind/:id', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'LAWYER', 'EDITOR'), (req, res) => {
  const kind = req.params.kind;
  const tableMap: Record<string, string> = {
    article: 'legal_articles',
    research: 'legal_research',
    report: 'legal_reports',
  };
  const table = tableMap[kind];
  if (!table) return res.status(400).json({ error: 'نوع غير صالح.' });
  const existing = db.prepare(`SELECT * FROM ${table} WHERE id = ? AND deleted_at IS NULL`).get(req.params.id) as any;
  if (!existing) return res.status(404).json({ error: 'السجل غير موجود.' });

  const isManager = ['SUPER_ADMIN', 'DIRECTOR', 'ADMIN'].includes(req.authUser!.role);
  if (!isManager && existing.created_by !== req.authUser!.profileId) {
    return res.status(403).json({ error: 'غير مصرح لك بتعديل هذا المحتوى.' });
  }

  const title = sanitizeText(req.body?.title ?? existing.title, 200);
  const content = sanitizeText(req.body?.content ?? existing.content, 15000);
  const summaryOrAbstract = sanitizeText(
    req.body?.summary ?? req.body?.abstract ?? existing.summary ?? existing.abstract ?? '',
    800
  );
  const specialty = sanitizeText(req.body?.specialty ?? existing.specialty, 120);
  const newHash = computeSourceHash([title, summaryOrAbstract, content, specialty]);
  const hasEn = Boolean(existing.title_en);
  const nextTransStatus =
    hasEn && existing.source_hash && existing.source_hash !== newHash
      ? 'needs_update'
      : existing.translation_status || 'not_created';
  const now = new Date().toISOString();

  if (kind === 'research') {
    db.prepare(`UPDATE legal_research SET title = ?, abstract = ?, content = ?, specialty = ?, source_hash = ?, translation_status = ?, updated_at = ?, updated_by = ? WHERE id = ?`).run(
      title,
      summaryOrAbstract,
      content,
      specialty,
      newHash,
      nextTransStatus,
      now,
      req.authUser!.profileId,
      req.params.id
    );
  } else {
    db.prepare(`UPDATE ${table} SET title = ?, summary = ?, content = ?, specialty = ?, source_hash = ?, translation_status = ?, updated_at = ?, updated_by = ? WHERE id = ?`).run(
      title,
      summaryOrAbstract,
      content,
      specialty,
      newHash,
      nextTransStatus,
      now,
      req.authUser!.profileId,
      req.params.id
    );
  }

  res.json({ ok: true, translation_status: nextTransStatus });
});

// --- Legal Terminology Glossary CRUD ---
router.get('/glossary', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'LAWYER', 'EDITOR'), (req, res) => {
  const category = sanitizeText(String(req.query.category || ''), 80);
  const search = sanitizeText(String(req.query.search || ''), 120).toLowerCase();
  let rows = db.prepare('SELECT * FROM legal_glossary WHERE deleted_at IS NULL ORDER BY category ASC, term_ar ASC').all() as any[];
  if (category && category !== 'all') {
    rows = rows.filter((r) => r.category === category);
  }
  if (search) {
    rows = rows.filter(
      (r) =>
        String(r.term_ar || '').toLowerCase().includes(search) ||
        String(r.term_en || '').toLowerCase().includes(search) ||
        String(r.explanation_ar || '').toLowerCase().includes(search) ||
        String(r.explanation_en || '').toLowerCase().includes(search)
    );
  }
  res.json(rows);
});

router.post('/glossary', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'EDITOR'), (req, res) => {
  const termAr = sanitizeText(req.body?.term_ar, 180);
  const termEn = sanitizeText(req.body?.term_en, 180);
  const category = sanitizeText(req.body?.category, 80);
  if (!termAr || !termEn || !GLOSSARY_CATEGORIES.some((c) => c.value === category)) {
    return res.status(400).json({ error: 'يرجى إدخال المصطلح العربي والإنجليزي واختيار التصنيف القانوني الصحيح.' });
  }
  const id = newId();
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO legal_glossary (id, term_ar, term_en, explanation_ar, explanation_en, category, usage_notes, is_active, created_at, updated_at, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    termAr,
    termEn,
    sanitizeText(req.body?.explanation_ar || '', 800),
    sanitizeText(req.body?.explanation_en || '', 800),
    category,
    sanitizeText(req.body?.usage_notes || '', 500),
    req.body?.is_active === false ? 0 : 1,
    now,
    now,
    req.authUser!.profileId
  );

  recordAuditLog({
    actorProfileId: req.authUser!.profileId,
    actorUsername: req.authUser!.username,
    actorRole: req.authUser!.role,
    action: 'GLOSSARY_TERM_CREATED',
    entityType: 'legal_glossary',
    entityId: id,
    ipAddress: req.ip,
    outcome: 'success',
    details: { termAr, termEn, category },
  });
  res.status(201).json({ id });
});

router.put('/glossary/:id', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'EDITOR'), (req, res) => {
  const existing = db.prepare('SELECT id FROM legal_glossary WHERE id = ? AND deleted_at IS NULL').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'المصطلح غير موجود.' });
  const termAr = sanitizeText(req.body?.term_ar, 180);
  const termEn = sanitizeText(req.body?.term_en, 180);
  const category = sanitizeText(req.body?.category, 80);
  if (!termAr || !termEn || !GLOSSARY_CATEGORIES.some((c) => c.value === category)) {
    return res.status(400).json({ error: 'بيانات المصطلح غير صالحة.' });
  }
  db.prepare(`
    UPDATE legal_glossary SET term_ar = ?, term_en = ?, explanation_ar = ?, explanation_en = ?, category = ?, usage_notes = ?, is_active = ?, updated_at = ?, updated_by = ?
    WHERE id = ?
  `).run(
    termAr,
    termEn,
    sanitizeText(req.body?.explanation_ar || '', 800),
    sanitizeText(req.body?.explanation_en || '', 800),
    category,
    sanitizeText(req.body?.usage_notes || '', 500),
    req.body?.is_active === false || req.body?.is_active === 0 ? 0 : 1,
    new Date().toISOString(),
    req.authUser!.profileId,
    req.params.id
  );
  res.json({ ok: true });
});

router.delete('/glossary/:id', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN'), (req, res) => {
  db.prepare('UPDATE legal_glossary SET deleted_at = ? WHERE id = ?').run(new Date().toISOString(), req.params.id);
  res.json({ ok: true });
});

// --- AI Legal Translation & Human Review Workflow ---
const TRANSLATION_TABLE_MAP: Record<TranslatableEntityType, string> = {
  article: 'legal_articles',
  research: 'legal_research',
  report: 'legal_reports',
  service: 'services',
  team: 'team_members',
  achievement: 'achievements',
  case: 'legal_cases',
  library: 'legal_library',
  section: 'site_sections',
  faq: 'faqs',
};

function applyTranslatedFieldsToRow(
  entityType: TranslatableEntityType,
  id: string,
  fields: Record<string, any>,
  status: TranslationStatus,
  enPublished: number,
  sourceHash: string,
  actorId: string
) {
  const table = TRANSLATION_TABLE_MAP[entityType];
  const now = new Date().toISOString();

  switch (entityType) {
    case 'article':
      db.prepare(`UPDATE legal_articles SET title_en=?, summary_en=?, content_en=?, specialty_en=?, author_name_en=?, keywords_en=?, translation_status=?, en_published=?, source_hash=?, updated_at=?, updated_by=? WHERE id=?`).run(
        sanitizeText(fields.title_en || '', 240),
        sanitizeText(fields.summary_en || '', 1000),
        sanitizeText(fields.content_en || '', 20000),
        sanitizeText(fields.specialty_en || '', 120),
        sanitizeText(fields.author_name_en || '', 140),
        JSON.stringify(Array.isArray(fields.keywords_en) ? fields.keywords_en.map((x: string) => sanitizeText(x, 80)) : []),
        status,
        enPublished,
        sourceHash,
        now,
        actorId,
        id
      );
      break;
    case 'research':
      db.prepare(`UPDATE legal_research SET title_en=?, abstract_en=?, content_en=?, specialty_en=?, author_name_en=?, source_info_en=?, keywords_en=?, translation_status=?, en_published=?, source_hash=?, updated_at=?, updated_by=? WHERE id=?`).run(
        sanitizeText(fields.title_en || '', 240),
        sanitizeText(fields.abstract_en || '', 1000),
        sanitizeText(fields.content_en || '', 20000),
        sanitizeText(fields.specialty_en || '', 120),
        sanitizeText(fields.author_name_en || '', 140),
        sanitizeText(fields.source_info_en || '', 200),
        JSON.stringify(Array.isArray(fields.keywords_en) ? fields.keywords_en.map((x: string) => sanitizeText(x, 80)) : []),
        status,
        enPublished,
        sourceHash,
        now,
        actorId,
        id
      );
      break;
    case 'report':
      db.prepare(`UPDATE legal_reports SET title_en=?, summary_en=?, content_en=?, specialty_en=?, author_name_en=?, translation_status=?, en_published=?, source_hash=?, updated_at=?, updated_by=? WHERE id=?`).run(
        sanitizeText(fields.title_en || '', 240),
        sanitizeText(fields.summary_en || '', 1000),
        sanitizeText(fields.content_en || '', 20000),
        sanitizeText(fields.specialty_en || '', 120),
        sanitizeText(fields.author_name_en || '', 140),
        status,
        enPublished,
        sourceHash,
        now,
        actorId,
        id
      );
      break;
    case 'service':
      db.prepare(`UPDATE services SET title_en=?, short_description_en=?, detailed_description_en=?, legal_specialty_en=?, bullet_points_en=?, allowed_lawsuit_types_en=?, seo_title_en=?, seo_description_en=?, translation_status=?, en_published=?, source_hash=?, updated_at=?, updated_by=? WHERE id=?`).run(
        sanitizeText(fields.title_en || '', 200),
        sanitizeText(fields.short_description_en || '', 600),
        sanitizeText(fields.detailed_description_en || '', 6000),
        sanitizeText(fields.legal_specialty_en || '', 140),
        JSON.stringify(Array.isArray(fields.bullet_points_en) ? fields.bullet_points_en.map((x: string) => sanitizeText(x, 400)) : []),
        JSON.stringify(Array.isArray(fields.allowed_lawsuit_types_en) ? fields.allowed_lawsuit_types_en.map((x: string) => sanitizeText(x, 150)) : []),
        sanitizeText(fields.seo_title_en || fields.title_en || '', 200),
        sanitizeText(fields.seo_description_en || fields.short_description_en || '', 400),
        status,
        enPublished,
        sourceHash,
        now,
        actorId,
        id
      );
      break;
    case 'team':
      db.prepare(`UPDATE team_members SET full_name_en=?, job_title_en=?, qualifications_en=?, specializations_en=?, bio_en=?, translation_status=?, en_published=?, source_hash=?, updated_at=?, updated_by=? WHERE id=?`).run(
        sanitizeText(fields.full_name_en || '', 160),
        sanitizeText(fields.job_title_en || '', 140),
        JSON.stringify(Array.isArray(fields.qualifications_en) ? fields.qualifications_en.map((x: string) => sanitizeText(x, 180)) : []),
        JSON.stringify(Array.isArray(fields.specializations_en) ? fields.specializations_en.map((x: string) => sanitizeText(x, 120)) : []),
        sanitizeText(fields.bio_en || '', 2500),
        status,
        enPublished,
        sourceHash,
        now,
        actorId,
        id
      );
      break;
    case 'achievement':
      db.prepare(`UPDATE achievements SET title_en=?, description_en=?, translation_status=?, en_published=?, source_hash=?, updated_at=?, updated_by=? WHERE id=?`).run(
        sanitizeText(fields.title_en || '', 240),
        sanitizeText(fields.description_en || '', 3000),
        status,
        enPublished,
        sourceHash,
        now,
        actorId,
        id
      );
      break;
    case 'case':
      db.prepare(`UPDATE legal_cases SET title_en=?, category_en=?, short_description_en=?, legal_issue_en=?, legal_handling_en=?, published_outcome_en=?, translation_status=?, en_published=?, source_hash=?, updated_at=?, updated_by=? WHERE id=?`).run(
        sanitizeText(fields.title_en || '', 240),
        sanitizeText(fields.category_en || '', 120),
        sanitizeText(fields.short_description_en || '', 800),
        sanitizeText(fields.legal_issue_en || '', 3000),
        sanitizeText(fields.legal_handling_en || '', 3000),
        sanitizeText(fields.published_outcome_en || '', 1500),
        status,
        enPublished,
        sourceHash,
        now,
        actorId,
        id
      );
      break;
    case 'library':
      db.prepare(`UPDATE legal_library SET title_en=?, description_en=?, document_type_en=?, specialty_en=?, source_info_en=?, keywords_en=?, translation_status=?, en_published=?, source_hash=?, updated_at=?, updated_by=? WHERE id=?`).run(
        sanitizeText(fields.title_en || '', 240),
        sanitizeText(fields.description_en || '', 2500),
        sanitizeText(fields.document_type_en || '', 120),
        sanitizeText(fields.specialty_en || '', 120),
        sanitizeText(fields.source_info_en || '', 240),
        JSON.stringify(Array.isArray(fields.keywords_en) ? fields.keywords_en.map((x: string) => sanitizeText(x, 80)) : []),
        status,
        enPublished,
        sourceHash,
        now,
        actorId,
        id
      );
      break;
    case 'section':
      db.prepare(`UPDATE site_sections SET title_en=?, subtitle_en=?, body_en=?, translation_status=?, en_published=?, source_hash=?, updated_at=? WHERE id=?`).run(
        sanitizeText(fields.title_en || '', 400),
        sanitizeText(fields.subtitle_en || '', 400),
        sanitizeText(fields.body_en || '', 4000),
        status,
        enPublished,
        sourceHash,
        now,
        id
      );
      break;
    case 'faq':
      db.prepare(`UPDATE ${table} SET question_en=?, answer_en=?, en_published=?, updated_at=? WHERE id=?`).run(
        sanitizeText(fields.question_en || '', 400),
        sanitizeText(fields.answer_en || '', 3000),
        enPublished,
        now,
        id
      );
      break;
  }
}

router.post(
  '/translations/generate',
  requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'EDITOR'),
  async (req, res) => {
    const entityType = sanitizeText(req.body?.entityType || '', 32) as TranslatableEntityType;
    const entityId = sanitizeText(req.body?.entityId || '', 80);
    const preserveManual = Boolean(req.body?.preserveManual);
    const table = TRANSLATION_TABLE_MAP[entityType];
    if (!table || !entityId) {
      return res.status(400).json({ error: 'يرجى تحديد نوع المحتوى ومعرّفه لإنشاء الترجمة.' });
    }

    const row = db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(entityId) as any;
    if (!row || row.deleted_at) {
      return res.status(404).json({ error: 'السجل المطلوب ترجمته غير موجود.' });
    }

    const spec = ENTITY_SPECS[entityType];
    const sourcePayload = spec.extractSource(row);
    const existingEnPayload = spec.extractExistingEn(row);
    const srcHash = computeSourceHash(Object.values(sourcePayload));

    try {
      const result = await generateLegalEnglishTranslation({
        entityType,
        sourcePayload,
        existingEnPayload,
        preserveManual,
      });

      // Strictly save AI output as draft (`ai_translated`) with `en_published = 0` so human review/approval is mandatory!
      applyTranslatedFieldsToRow(
        entityType,
        entityId,
        result.translatedFields,
        'ai_translated',
        0,
        srcHash,
        req.authUser!.profileId
      );

      db.prepare(`
        INSERT INTO translation_history (id, entity_type, entity_id, source_hash, mode, previous_status, new_status, model_name, glossary_terms_used, translated_snapshot, actor_profile_id, actor_username, created_at)
        VALUES (?, ?, ?, ?, ?, ?, 'ai_translated', ?, ?, ?, ?, ?, ?)
      `).run(
        newId(),
        entityType,
        entityId,
        srcHash,
        preserveManual ? 'ai_regenerate_preserve_manual' : 'ai_generate',
        row.translation_status || 'not_created',
        result.modelName,
        result.glossaryTermsUsed,
        JSON.stringify(result.translatedFields),
        req.authUser!.profileId,
        req.authUser!.username,
        new Date().toISOString()
      );

      recordAuditLog({
        actorProfileId: req.authUser!.profileId,
        actorUsername: req.authUser!.username,
        actorRole: req.authUser!.role,
        action: 'AI_TRANSLATION_GENERATED',
        entityType,
        entityId,
        ipAddress: req.ip,
        outcome: 'success',
        details: { model: result.modelName, glossaryTermsUsed: result.glossaryTermsUsed, preserveManual },
      });

      return res.json({
        ok: true,
        translation_status: 'ai_translated',
        en_published: 0,
        source_hash: srcHash,
        translatedFields: result.translatedFields,
      });
    } catch (err: any) {
      return res.status(err?.status || 500).json({
        error: err?.message || 'تعذر الاتصال بمحرك الترجمة القانونية الذكي.',
      });
    }
  }
);

router.put(
  '/translations/:entityType/:id',
  requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'EDITOR'),
  (req, res) => {
    const entityType = sanitizeText(req.params.entityType, 32) as TranslatableEntityType;
    const entityId = sanitizeText(req.params.id, 80);
    const table = TRANSLATION_TABLE_MAP[entityType];
    if (!table) return res.status(400).json({ error: 'نوع المحتوى غير صالح.' });

    const row = db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(entityId) as any;
    if (!row || row.deleted_at) return res.status(404).json({ error: 'السجل غير موجود.' });

    const requestedStatus = sanitizeText(req.body?.translation_status || 'under_review', 32) as TranslationStatus;
    const canApprove = ['SUPER_ADMIN', 'DIRECTOR', 'ADMIN'].includes(req.authUser!.role);
    const wantsPublish = Boolean(req.body?.en_published) || requestedStatus === 'published' || requestedStatus === 'approved';

    if (wantsPublish && !canApprove) {
      return res.status(403).json({ error: 'اعتماد ونشر النسخة الإنجليزية محصور بالإدارة أو المدير.' });
    }

    const finalStatus: TranslationStatus = wantsPublish
      ? requestedStatus === 'approved'
        ? 'approved'
        : 'published'
      : requestedStatus;
    const finalEnPublished = req.body?.en_published ? 1 : finalStatus === 'published' ? 1 : 0;

    const spec = ENTITY_SPECS[entityType];
    const sourcePayload = spec.extractSource(row);
    const srcHash = computeSourceHash(Object.values(sourcePayload));
    const fields = req.body?.fields || {};

    applyTranslatedFieldsToRow(
      entityType,
      entityId,
      fields,
      finalStatus,
      finalEnPublished,
      srcHash,
      req.authUser!.profileId
    );

    db.prepare(`
      INSERT INTO translation_history (id, entity_type, entity_id, source_hash, mode, previous_status, new_status, model_name, glossary_terms_used, translated_snapshot, actor_profile_id, actor_username, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'human_review', 0, ?, ?, ?, ?)
    `).run(
      newId(),
      entityType,
      entityId,
      srcHash,
      finalEnPublished ? 'approve_and_publish' : 'manual_edit',
      row.translation_status || 'not_created',
      finalStatus,
      JSON.stringify(fields),
      req.authUser!.profileId,
      req.authUser!.username,
      new Date().toISOString()
    );

    recordAuditLog({
      actorProfileId: req.authUser!.profileId,
      actorUsername: req.authUser!.username,
      actorRole: req.authUser!.role,
      action: finalEnPublished ? 'TRANSLATION_PUBLISHED' : 'TRANSLATION_SAVED',
      entityType,
      entityId,
      ipAddress: req.ip,
      outcome: 'success',
      details: { status: finalStatus, enPublished: finalEnPublished },
    });

    res.json({ ok: true, translation_status: finalStatus, en_published: finalEnPublished, source_hash: srcHash });
  }
);

router.get(
  '/translations/history/:entityType/:id',
  requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'EDITOR'),
  (req, res) => {
    const rows = db
      .prepare('SELECT * FROM translation_history WHERE entity_type = ? AND entity_id = ? ORDER BY created_at DESC LIMIT 25')
      .all(sanitizeText(req.params.entityType, 32), sanitizeText(req.params.id, 80));
    res.json(rows);
  }
);

// --- Immutable Audit Logs (Read-only for SUPER_ADMIN and DIRECTOR) ---
router.get('/audit-logs', requireRoles('SUPER_ADMIN', 'DIRECTOR'), (_req, res) => {
  const rows = db.prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 200').all();
  res.json(rows);
});

export default router;

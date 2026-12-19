import { Router } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { z } from 'zod';
import { db, newId, createNotification } from '../db/database';
import { createRateLimiter, sanitizeText } from '../security/middleware';
import { dispatchLegalRequestEmails } from '../services/emailService';
import {
  ALLOWED_REQUEST_EXTS,
  BOOKING_STATUS_LABELS,
  BOOKING_STATUS_LABELS_EN,
  MAX_ATTACHMENTS_COUNT,
  MAX_ATTACHMENT_SIZE_BYTES,
  generateBookingReference,
  isValidIraqiOrIntlPhone,
  validateApplicantData,
  validateAttachmentFilenameAndSize,
  type ApplicantType,
  type BookingStatus,
  type Locale,
  type UrgencyLevel,
} from '../../src/lib/domain';

const router = Router();
const submissionLimiter = createRateLimiter(15, 15 * 60 * 1000, 'public-submit');
const trackLimiter = createRateLimiter(20, 15 * 60 * 1000, 'public-track');
const analyticsLimiter = createRateLimiter(120, 60 * 1000, 'analytics');

const PRIVATE_UPLOAD_DIR = path.resolve(process.cwd(), 'uploads', 'private');
if (!fs.existsSync(PRIVATE_UPLOAD_DIR)) {
  fs.mkdirSync(PRIVATE_UPLOAD_DIR, { recursive: true });
}

const ALLOWED_DOC_MIMES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

function verifyMagicBytes(ext: string, buf: Buffer): boolean {
  if (buf.length < 4) return false;
  if (ext === '.pdf') {
    return buf.subarray(0, 5).toString('ascii') === '%PDF-';
  }
  if (ext === '.jpg' || ext === '.jpeg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (ext === '.png') {
    return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  }
  if (ext === '.docx') {
    // DOCX is OOXML ZIP container (PK\x03\x04)
    return buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04;
  }
  if (ext === '.doc') {
    // Legacy OLE2 Compound Binary (D0 CF 11 E0)
    return buf[0] === 0xd0 && buf[1] === 0xcf && buf[2] === 0x11 && buf[3] === 0xe0;
  }
  return false;
}

const bookingUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_ATTACHMENT_SIZE_BYTES, files: MAX_ATTACHMENTS_COUNT },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const metaCheck = validateAttachmentFilenameAndSize(file.originalname, 1024);
    if (!metaCheck.valid || !ALLOWED_DOC_MIMES.has(file.mimetype) || !ALLOWED_REQUEST_EXTS.has(ext)) {
      return cb(new Error('صيغة الملف غير مدعومة أو غير مسموحة. الصيغ المعتمدة: PDF, DOC, DOCX, JPG, PNG.'));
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

router.get('/site-data', (_req, res) => {
  const settingsRows = db.prepare('SELECT setting_key, setting_value FROM site_settings').all() as any[];
  const settings: Record<string, any> = {};
  for (const row of settingsRows) {
    settings[row.setting_key] = parseJsonSafe(row.setting_value, {});
  }

  const sections = (
    db.prepare('SELECT * FROM site_sections WHERE is_visible = 1 ORDER BY display_order ASC').all() as any[]
  ).map((s) => {
    const enOk = s.en_published === 1;
    return {
      ...s,
      title_en: enOk ? s.title_en : '',
      subtitle_en: enOk ? s.subtitle_en : '',
      body_en: enOk ? s.body_en : '',
      config_json: parseJsonSafe(s.config_json, {}),
      config_json_en: enOk ? parseJsonSafe(s.config_json_en, {}) : {},
    };
  });

  const navigation = db
    .prepare('SELECT * FROM navigation_items WHERE is_visible = 1 ORDER BY display_order ASC')
    .all();

  const services = (
    db.prepare('SELECT * FROM services WHERE is_published = 1 AND deleted_at IS NULL ORDER BY display_order ASC').all() as any[]
  ).map((s) => {
    const enOk = s.en_published === 1;
    return {
      ...s,
      title_en: enOk ? s.title_en : '',
      short_description_en: enOk ? s.short_description_en : '',
      detailed_description_en: enOk ? s.detailed_description_en : '',
      legal_specialty_en: enOk ? s.legal_specialty_en : '',
      seo_title_en: enOk ? s.seo_title_en : '',
      seo_description_en: enOk ? s.seo_description_en : '',
      bullet_points: parseJsonSafe(s.bullet_points, []),
      bullet_points_en: enOk ? parseJsonSafe(s.bullet_points_en, []) : [],
      gallery_urls: parseJsonSafe(s.gallery_urls, []),
      faqs: parseJsonSafe(s.faqs, []),
      faqs_en: enOk ? parseJsonSafe(s.faqs_en, []) : [],
      allowed_lawsuit_types: parseJsonSafe(s.allowed_lawsuit_types, []),
      allowed_lawsuit_types_en: enOk ? parseJsonSafe(s.allowed_lawsuit_types_en, []) : [],
    };
  });

  const team = (
    db.prepare('SELECT * FROM team_members WHERE is_published = 1 AND deleted_at IS NULL ORDER BY display_order ASC').all() as any[]
  ).map((m) => {
    const enOk = m.en_published === 1;
    const isSpecPending = m.specialization_pending === 1;
    const isPhotoApproved = m.photo_approved === 1;
    return {
      ...m,
      full_name_en: enOk ? m.full_name_en : '',
      job_title_en: enOk ? m.job_title_en : '',
      bio_en: enOk ? m.bio_en : '',
      photo_url: isPhotoApproved ? m.photo_url : null,
      pending_photo_url: null,
      qualifications: parseJsonSafe(m.qualifications, []),
      qualifications_en: enOk ? parseJsonSafe(m.qualifications_en, []) : [],
      specializations: isSpecPending ? [] : parseJsonSafe(m.specializations, []),
      specializations_en: isSpecPending || !enOk ? [] : parseJsonSafe(m.specializations_en, []),
      achievements_summary: parseJsonSafe(m.achievements_summary, []),
      achievements_summary_en: enOk ? parseJsonSafe(m.achievements_summary_en, []) : [],
      social_links: parseJsonSafe(m.social_links, {}),
    };
  });

  const achievements = (
    db.prepare('SELECT * FROM achievements WHERE is_published = 1 AND deleted_at IS NULL ORDER BY display_order ASC, created_at DESC').all() as any[]
  ).map((a) => ({
    ...a,
    title_en: a.en_published === 1 ? a.title_en : '',
    description_en: a.en_published === 1 ? a.description_en : '',
  }));

  const cases = (
    db.prepare('SELECT * FROM legal_cases WHERE is_published = 1 AND is_anonymized_verified = 1 AND deleted_at IS NULL ORDER BY created_at DESC').all() as any[]
  ).map((c) => {
    const enOk = c.en_published === 1;
    return {
      ...c,
      title_en: enOk ? c.title_en : '',
      category_en: enOk ? c.category_en : '',
      short_description_en: enOk ? c.short_description_en : '',
      legal_issue_en: enOk ? c.legal_issue_en : '',
      legal_handling_en: enOk ? c.legal_handling_en : '',
      published_outcome_en: enOk ? c.published_outcome_en : '',
      attachments: parseJsonSafe(c.attachments, []),
    };
  });

  const articles = (
    db.prepare("SELECT * FROM legal_articles WHERE workflow_status = 'published' AND deleted_at IS NULL ORDER BY published_at DESC, created_at DESC").all() as any[]
  ).map((a) => {
    const enOk = a.en_published === 1;
    return {
      ...a,
      title_en: enOk ? a.title_en : '',
      summary_en: enOk ? a.summary_en : '',
      content_en: enOk ? a.content_en : '',
      specialty_en: enOk ? a.specialty_en : '',
      author_name_en: enOk ? a.author_name_en : '',
      keywords: parseJsonSafe(a.keywords, []),
      keywords_en: enOk ? parseJsonSafe(a.keywords_en, []) : [],
    };
  });

  const research = (
    db.prepare("SELECT * FROM legal_research WHERE workflow_status = 'published' AND deleted_at IS NULL ORDER BY published_at DESC, created_at DESC").all() as any[]
  ).map((r) => {
    const enOk = r.en_published === 1;
    return {
      ...r,
      title_en: enOk ? r.title_en : '',
      abstract_en: enOk ? r.abstract_en : '',
      content_en: enOk ? r.content_en : '',
      specialty_en: enOk ? r.specialty_en : '',
      author_name_en: enOk ? r.author_name_en : '',
      source_info_en: enOk ? r.source_info_en : '',
      keywords: parseJsonSafe(r.keywords, []),
      keywords_en: enOk ? parseJsonSafe(r.keywords_en, []) : [],
    };
  });

  const reports = (
    db.prepare("SELECT * FROM legal_reports WHERE workflow_status = 'published' AND deleted_at IS NULL ORDER BY published_at DESC, created_at DESC").all() as any[]
  ).map((rp) => {
    const enOk = rp.en_published === 1;
    return {
      ...rp,
      title_en: enOk ? rp.title_en : '',
      summary_en: enOk ? rp.summary_en : '',
      content_en: enOk ? rp.content_en : '',
      specialty_en: enOk ? rp.specialty_en : '',
      author_name_en: enOk ? rp.author_name_en : '',
    };
  });

  const libraryCategories = db
    .prepare('SELECT * FROM library_categories WHERE deleted_at IS NULL ORDER BY display_order ASC')
    .all();

  const libraryItems = (
    db.prepare(`
      SELECT l.*, c.name_ar as category_name, c.name_en as category_name_en, c.slug as category_slug
      FROM legal_library l
      LEFT JOIN library_categories c ON c.id = l.category_id
      WHERE l.is_published = 1 AND l.deleted_at IS NULL
      ORDER BY l.created_at DESC
    `).all() as any[]
  ).map((item) => {
    const enOk = item.en_published === 1;
    return {
      ...item,
      title_en: enOk ? item.title_en : '',
      description_en: enOk ? item.description_en : '',
      document_type_en: enOk ? item.document_type_en : '',
      specialty_en: enOk ? item.specialty_en : '',
      source_info_en: enOk ? item.source_info_en : '',
      keywords: parseJsonSafe(item.keywords, []),
      keywords_en: enOk ? parseJsonSafe(item.keywords_en, []) : [],
    };
  });

  const customPages = (
    db.prepare('SELECT * FROM site_pages WHERE is_published = 1 AND deleted_at IS NULL ORDER BY created_at DESC').all() as any[]
  ).map((p) => ({
    ...p,
    content_json: parseJsonSafe(p.content_json, {}),
    content_json_en: p.en_published === 1 ? parseJsonSafe(p.content_json_en, {}) : {},
  }));

  const faqs = (db.prepare('SELECT * FROM faqs WHERE is_published = 1 ORDER BY display_order ASC').all() as any[]).map((f) => ({
    ...f,
    question_en: f.en_published === 1 ? f.question_en : '',
    answer_en: f.en_published === 1 ? f.answer_en : '',
  }));

  res.json({
    settings,
    sections,
    navigation,
    services,
    team,
    achievements,
    cases,
    articles,
    research,
    reports,
    libraryCategories,
    libraryItems,
    customPages,
    faqs,
  });
});

router.get('/services/:slug', (req, res) => {
  const slug = sanitizeText(req.params.slug, 120);
  const service = db
    .prepare('SELECT * FROM services WHERE slug = ? AND is_published = 1 AND deleted_at IS NULL')
    .get(slug) as any;
  if (!service) return res.status(404).json({ error: 'الخدمة المطلوبة غير موجودة.' });

  db.prepare('UPDATE services SET view_count = view_count + 1 WHERE id = ?').run(service.id);
  const extraFaqs = db.prepare('SELECT * FROM faqs WHERE service_id = ? AND is_published = 1 ORDER BY display_order ASC').all(service.id);
  const enOk = service.en_published === 1;

  res.json({
    ...service,
    title_en: enOk ? service.title_en : '',
    short_description_en: enOk ? service.short_description_en : '',
    detailed_description_en: enOk ? service.detailed_description_en : '',
    legal_specialty_en: enOk ? service.legal_specialty_en : '',
    seo_title_en: enOk ? service.seo_title_en : '',
    seo_description_en: enOk ? service.seo_description_en : '',
    bullet_points: parseJsonSafe(service.bullet_points, []),
    bullet_points_en: enOk ? parseJsonSafe(service.bullet_points_en, []) : [],
    gallery_urls: parseJsonSafe(service.gallery_urls, []),
    allowed_lawsuit_types: parseJsonSafe(service.allowed_lawsuit_types, []),
    allowed_lawsuit_types_en: enOk ? parseJsonSafe(service.allowed_lawsuit_types_en, []) : [],
    faqs: [...parseJsonSafe<any[]>(service.faqs, []), ...extraFaqs],
    faqs_en: enOk ? parseJsonSafe<any[]>(service.faqs_en, []) : [],
  });
});

router.get('/team/:slug', (req, res) => {
  const slug = sanitizeText(req.params.slug, 120);
  const member = db
    .prepare('SELECT * FROM team_members WHERE slug = ? AND is_published = 1 AND deleted_at IS NULL')
    .get(slug) as any;
  if (!member) return res.status(404).json({ error: 'العضو غير موجود.' });

  const articles = db
    .prepare("SELECT id, slug, title, title_en, summary, summary_en, specialty, specialty_en, en_published, published_at FROM legal_articles WHERE author_id = ? AND workflow_status = 'published' AND deleted_at IS NULL")
    .all(member.id);
  const research = db
    .prepare("SELECT id, slug, title, title_en, abstract, abstract_en, specialty, specialty_en, en_published, published_at FROM legal_research WHERE author_id = ? AND workflow_status = 'published' AND deleted_at IS NULL")
    .all(member.id);
  const reports = db
    .prepare("SELECT id, slug, title, title_en, summary, summary_en, specialty, specialty_en, en_published, published_at FROM legal_reports WHERE author_id = ? AND workflow_status = 'published' AND deleted_at IS NULL")
    .all(member.id);

  const enOk = member.en_published === 1;
  const isSpecPending = member.specialization_pending === 1;
  const isPhotoApproved = member.photo_approved === 1;

  res.json({
    ...member,
    full_name_en: enOk ? member.full_name_en : '',
    job_title_en: enOk ? member.job_title_en : '',
    bio_en: enOk ? member.bio_en : '',
    photo_url: isPhotoApproved ? member.photo_url : null,
    pending_photo_url: null,
    qualifications: parseJsonSafe(member.qualifications, []),
    qualifications_en: enOk ? parseJsonSafe(member.qualifications_en, []) : [],
    specializations: isSpecPending ? [] : parseJsonSafe(member.specializations, []),
    specializations_en: isSpecPending || !enOk ? [] : parseJsonSafe(member.specializations_en, []),
    achievements_summary: parseJsonSafe(member.achievements_summary, []),
    achievements_summary_en: enOk ? parseJsonSafe(member.achievements_summary_en, []) : [],
    social_links: parseJsonSafe(member.social_links, {}),
    articles,
    research,
    reports,
  });
});

const consultationSchema = z.object({
  fullName: z.string().min(3).max(120),
  phone: z.string().min(8).max(24),
  email: z.string().email().optional().or(z.literal('')),
  legalSpecialty: z.string().min(2).max(120),
  subject: z.string().min(3).max(200),
  summary: z.string().min(10).max(2000),
  preferredContactMethod: z.enum(['phone', 'email', 'whatsapp', 'in_person']).default('phone'),
  confidentialityAcknowledged: z.literal(true),
});

router.post('/consultations', submissionLimiter, (req, res) => {
  const parsed = consultationSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'يرجى التحقق من اكتمال الحقول المطلوبة وصحة البيانات.' });
  }
  if (!isValidIraqiOrIntlPhone(parsed.data.phone)) {
    return res.status(400).json({ error: 'رقم الهاتف المدخل غير صالح.' });
  }

  const id = newId();
  const referenceCode = generateBookingReference();
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO consultation_requests (id, reference_code, full_name, phone, email, legal_specialty, subject, summary, preferred_contact_method, status, confidentiality_acknowledged, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', 1, ?, ?)
  `).run(
    id,
    referenceCode,
    sanitizeText(parsed.data.fullName, 120),
    sanitizeText(parsed.data.phone, 24),
    parsed.data.email ? sanitizeText(parsed.data.email, 120) : null,
    sanitizeText(parsed.data.legalSpecialty, 120),
    sanitizeText(parsed.data.subject, 200),
    sanitizeText(parsed.data.summary, 2000),
    parsed.data.preferredContactMethod,
    now,
    now
  );

  createNotification({
    targetRole: 'DIRECTOR',
    title: 'طلب استشارة قانونية جديد',
    message: `ورد طلب استشارة برقم مرجعي ${referenceCode} في تخصص ${sanitizeText(parsed.data.legalSpecialty, 80)}`,
    category: 'consultation',
    relatedEntityId: id,
  });

  return res.status(201).json({
    id,
    referenceCode,
    message: 'تم استلام طلب الاستشارة بنجاح. سيتواصل معكم الفريق المختص وفق سرية مهنية تامة.',
  });
});

async function handleLegalServiceRequest(req: any, res: any) {
  const rawBody = req.body || {};
  const locale: Locale = rawBody.locale === 'en' ? 'en' : 'ar';
  const applicantType = (sanitizeText(rawBody.applicantType || 'individual', 24) as ApplicantType) || 'individual';
  if (!['company', 'office', 'individual', 'organization'].includes(applicantType)) {
    return res.status(400).json({ error: locale === 'en' ? 'Invalid applicant classification.' : 'صفة مقدم الطلب غير صالحة.' });
  }

  const applicantDetails = parseJsonSafe<Record<string, any>>(
    typeof rawBody.applicantDetails === 'string' ? rawBody.applicantDetails : JSON.stringify(rawBody.applicantDetails || {}),
    {}
  );
  const issueDetails = parseJsonSafe<Record<string, any>>(
    typeof rawBody.issueDetails === 'string' ? rawBody.issueDetails : JSON.stringify(rawBody.issueDetails || {}),
    {}
  );
  const caseDetails = parseJsonSafe<Record<string, any>>(
    typeof rawBody.caseDetails === 'string' ? rawBody.caseDetails : JSON.stringify(rawBody.caseDetails || {}),
    {}
  );

  const phone = sanitizeText(rawBody.phone || applicantDetails.phone || '', 24);
  const email = sanitizeText(rawBody.email || applicantDetails.email || '', 120);
  const governorate = sanitizeText(applicantDetails.governorate || rawBody.governorate || 'بغداد', 60);

  const applicantCheck = validateApplicantData({
    applicantType,
    companyName: applicantDetails.companyName,
    companyType: applicantDetails.companyType,
    authorizedPerson: applicantDetails.authorizedPerson,
    officeName: applicantDetails.officeName,
    officeTypeActivity: applicantDetails.officeTypeActivity,
    entityName: applicantDetails.entityName,
    entityType: applicantDetails.entityType,
    fullName: rawBody.fullName || applicantDetails.fullName,
    phone,
    email,
    governorate,
    locale,
  });

  if (!applicantCheck.valid) {
    return res.status(400).json({ error: applicantCheck.error });
  }

  const ack = rawBody.confidentialityAcknowledged === true || rawBody.confidentialityAcknowledged === 'true';
  if (!ack) {
    return res.status(400).json({
      error:
        locale === 'en'
          ? 'Please acknowledge confidentiality and legal disclaimer terms before submitting.'
          : 'يجب الإقرار القانوني والموافقة على تنبيه السرية المهنية قبل إرسال الطلب.',
    });
  }

  const serviceTitle = sanitizeText(rawBody.serviceTitle, 160);
  const legalSpecialty = sanitizeText(rawBody.legalSpecialty || 'الاستشارات القانونية للشركات', 120);
  const summary = sanitizeText(rawBody.summary || issueDetails.detailedDescription || '', 3000);
  if (!serviceTitle || summary.length < 10) {
    return res.status(400).json({
      error:
        locale === 'en'
          ? 'Please select a legal service and provide a clear description (at least 10 characters).'
          : 'يرجى تحديد الخدمة المطلوبة وكتابة وصف واضح للمشكلة لا يقل عن 10 أحرف.',
    });
  }

  const urgencyLevel = (sanitizeText(rawBody.urgencyLevel || 'normal', 24) as UrgencyLevel) || 'normal';
  const urgentDeadline = sanitizeText(rawBody.urgentDeadline || '', 120);
  if ((urgencyLevel === 'urgent' || urgencyLevel === 'very_urgent') && !urgentDeadline) {
    return res.status(400).json({
      error:
        locale === 'en'
          ? 'For urgent requests, please specify the court date, statutory deadline, or reason for urgency.'
          : 'عند اختيار درجة استعجال عالية، يرجى تحديد موعد الجلسة أو المهلة القانونية أو سبب الاستعجال.',
    });
  }

  // Validate uploaded files (extension, MIME, size, and strict magic-byte check)
  const files = (req.files as Express.Multer.File[]) || [];
  const validatedFiles: Array<{ file: Express.Multer.File; ext: string }> = [];
  for (const file of files) {
    const ext = path.extname(file.originalname).toLowerCase();
    const check = validateAttachmentFilenameAndSize(file.originalname, file.size);
    if (!check.valid || !verifyMagicBytes(ext, file.buffer)) {
      return res.status(400).json({
        error: check.reason || `تعذر التحقق من سلامة الملف "${file.originalname}". يرجى التأكد من أنها ملفات PDF/DOC/DOCX/JPG/PNG أصلية.`,
      });
    }
    validatedFiles.push({ file, ext });
  }

  const bookingId = newId();
  const referenceCode = generateBookingReference();
  const now = new Date().toISOString();

  let validServiceId: string | null = null;
  let resolvedServiceSlug = sanitizeText(rawBody.serviceSlug || '', 120);
  if (rawBody.serviceId) {
    const srv = db.prepare('SELECT id, slug FROM services WHERE id = ? AND deleted_at IS NULL').get(rawBody.serviceId) as
      | { id: string; slug: string }
      | undefined;
    if (srv) {
      validServiceId = srv.id;
      resolvedServiceSlug = srv.slug;
    }
  } else if (resolvedServiceSlug) {
    const srv = db.prepare('SELECT id, slug FROM services WHERE slug = ? AND deleted_at IS NULL').get(resolvedServiceSlug) as
      | { id: string; slug: string }
      | undefined;
    if (srv) validServiceId = srv.id;
  }

  const sanitizedApplicantDetails = {
    ...applicantDetails,
    governorate,
    phone,
    email: email || '',
  };

  const history = [{ status: 'new', changedAt: now, note: 'تم تسجيل طلب الخدمة القانونية بنجاح عبر المنصة الإلكترونية' }];
  const attachmentNames: Array<{ name: string; sizeBytes: number }> = [];

  db.exec('BEGIN');
  try {
    db.prepare(`
      INSERT INTO bookings (
        id, reference_code, service_id, service_slug, service_title,
        applicant_type, applicant_details, full_name, phone, email,
        legal_specialty, lawsuit_type, issue_details, case_details,
        urgency_level, urgent_deadline, summary,
        preferred_contact_method, preferred_date, preferred_time,
        status, status_history, follow_up_logs, confidentiality_acknowledged, created_at, updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', ?, '[]', 1, ?, ?)
    `).run(
      bookingId,
      referenceCode,
      validServiceId,
      resolvedServiceSlug || null,
      serviceTitle,
      applicantType,
      JSON.stringify(sanitizedApplicantDetails),
      sanitizeText(applicantCheck.normalizedDisplayName, 160),
      phone,
      email || null,
      legalSpecialty,
      sanitizeText(rawBody.lawsuitType || '', 120) || null,
      JSON.stringify(issueDetails),
      JSON.stringify(caseDetails),
      urgencyLevel,
      urgentDeadline || null,
      summary,
      sanitizeText(rawBody.preferredContactMethod || 'phone', 24),
      rawBody.preferredDate ? sanitizeText(rawBody.preferredDate, 20) : null,
      rawBody.preferredTime ? sanitizeText(rawBody.preferredTime, 30) : null,
      JSON.stringify(history),
      now,
      now
    );

    for (const { file, ext } of validatedFiles) {
      const storedFilename = `${crypto.randomUUID()}${ext}`;
      const targetPath = path.resolve(PRIVATE_UPLOAD_DIR, storedFilename);
      if (!targetPath.startsWith(PRIVATE_UPLOAD_DIR + path.sep)) continue;
      fs.writeFileSync(targetPath, file.buffer);

      db.prepare(`
        INSERT INTO request_attachments (id, booking_id, storage_bucket, storage_path, original_name, mime_type, size_bytes, scan_status, created_at)
        VALUES (?, ?, 'private-legal-documents', ?, ?, ?, ?, 'verified', ?)
      `).run(
        newId(),
        bookingId,
        storedFilename,
        sanitizeText(file.originalname, 150),
        file.mimetype,
        file.size,
        now
      );
      attachmentNames.push({ name: file.originalname, sizeBytes: file.size });
    }

    db.exec('COMMIT');
  } catch {
    db.exec('ROLLBACK');
    return res.status(500).json({ error: 'حدث خطأ أثناء حفظ الطلب. يرجى المحاولة مجدداً.' });
  }

  createNotification({
    targetRole: 'DIRECTOR',
    title: urgencyLevel === 'very_urgent' ? 'طلب خدمة قانونية عاجل جداً' : 'طلب خدمة قانونية جديد',
    message: `طلب "${serviceTitle}" من ${applicantCheck.normalizedDisplayName} — الرقم المرجعي ${referenceCode}`,
    category: 'booking',
    relatedEntityId: bookingId,
  });

  // Dispatch formatted Arabic HTML notification to company official email + optional client confirmation
  const emailResult = await dispatchLegalRequestEmails({
    requestId: bookingId,
    referenceCode,
    applicantType,
    applicantDetails: sanitizedApplicantDetails,
    fullName: applicantCheck.normalizedDisplayName,
    phone,
    email: email || null,
    serviceTitle,
    legalSpecialty,
    lawsuitType: sanitizeText(rawBody.lawsuitType || '', 120) || null,
    issueDetails,
    caseDetails: issueDetails.hasActiveCase ? caseDetails : null,
    urgencyLevel,
    urgentDeadline: urgentDeadline || null,
    summary,
    attachmentNames,
    createdAt: now,
  });

  return res.status(201).json({
    id: bookingId,
    referenceCode,
    status: 'new',
    firmEmailTarget: emailResult.firmEmailTarget,
    firmEmailDeliveryStatus: emailResult.firmDeliveryStatus,
    message:
      locale === 'en'
        ? 'Your legal service request has been submitted securely and routed to the firm’s legal administration.'
        : 'تم تسجيل طلب الخدمة القانونية بنجاح، وإرسال التفاصيل إلى البريد الرسمي للمكتب مع حفظ المرفقات بأمان.',
  });
}

router.post('/bookings', submissionLimiter, bookingUpload.array('attachments', MAX_ATTACHMENTS_COUNT), (req, res) => {
  void handleLegalServiceRequest(req, res);
});

router.post('/requests', submissionLimiter, bookingUpload.array('attachments', MAX_ATTACHMENTS_COUNT), (req, res) => {
  void handleLegalServiceRequest(req, res);
});

// Identity-Verified Public Request Status Tracker (Never leaks sensitive/internal data)
router.post('/requests/track', trackLimiter, (req, res) => {
  const locale: Locale = req.body?.locale === 'en' ? 'en' : 'ar';
  const referenceCode = sanitizeText(req.body?.referenceCode || '', 40).toUpperCase();
  const verificationContact = sanitizeText(req.body?.verificationContact || '', 120);
  if (!referenceCode || !verificationContact) {
    return res.status(400).json({
      error:
        locale === 'en'
          ? 'Please enter the reference code and registered phone number or email for verification.'
          : 'يرجى إدخال الرقم المرجعي ورقم الهاتف أو البريد الإلكتروني المسجل للتحقق.',
    });
  }

  const booking = db
    .prepare('SELECT * FROM bookings WHERE UPPER(reference_code) = ? AND deleted_at IS NULL')
    .get(referenceCode) as any;

  if (!booking) {
    return res.status(404).json({
      error:
        locale === 'en'
          ? 'No legal service request matches the provided reference code and verification details.'
          : 'لم يتم العثور على طلب يطابق الرقم المرجعي وبيانات التحقق.',
    });
  }

  const normalizedPhone = (s: string) => s.replace(/[\s\-()+]/g, '').replace(/^00/, '');
  const inputDigits = normalizedPhone(verificationContact);
  const storedDigits = normalizedPhone(String(booking.phone || ''));
  const phoneMatches =
    inputDigits.length >= 7 &&
    storedDigits.length >= 7 &&
    (storedDigits.endsWith(inputDigits) || inputDigits.endsWith(storedDigits) || storedDigits === inputDigits);
  const emailMatches =
    Boolean(booking.email) &&
    verificationContact.toLowerCase() === String(booking.email).trim().toLowerCase();

  if (!phoneMatches && !emailMatches) {
    return res.status(404).json({
      error:
        locale === 'en'
          ? 'No legal service request matches the provided reference code and verification details.'
          : 'لم يتم العثور على طلب يطابق الرقم المرجعي وبيانات التحقق.',
    });
  }

  const rawHistory = parseJsonSafe<Array<{ status: string; changedAt: string; note?: string }>>(booking.status_history, []);
  const safeTimeline = rawHistory.map((h) => ({
    status: h.status,
    changedAt: h.changedAt,
  }));

  const statusMap = locale === 'en' ? BOOKING_STATUS_LABELS_EN : BOOKING_STATUS_LABELS;

  return res.json({
    referenceCode: booking.reference_code,
    serviceTitle: booking.service_title,
    legalSpecialty: booking.legal_specialty,
    applicantType: booking.applicant_type || 'individual',
    urgencyLevel: booking.urgency_level || 'normal',
    status: booking.status,
    statusLabel: statusMap[booking.status as BookingStatus] || booking.status,
    scheduledReviewAt: booking.scheduled_review_at || null,
    createdAt: booking.created_at,
    updatedAt: booking.updated_at,
    statusHistory: safeTimeline,
  });
});

// Privacy-Aware Visitor & Click Analytics Collector
router.post('/analytics/consent', analyticsLimiter, (req, res) => {
  const visitorId = sanitizeText(req.body?.visitorId || '', 64);
  if (!visitorId) return res.status(400).json({ error: 'visitorId required' });
  const now = new Date().toISOString();
  const expires = new Date(Date.now() + 180 * 24 * 60 * 60 * 1000).toISOString();
  db.prepare(`
    INSERT INTO consent_records (id, anonymous_visitor_id, essential_accepted, analytics_accepted, marketing_accepted, policy_version, recorded_at, expires_at)
    VALUES (?, ?, 1, ?, ?, '1.0', ?, ?)
  `).run(newId(), visitorId, req.body?.analyticsAccepted ? 1 : 0, req.body?.marketingAccepted ? 1 : 0, now, expires);

  res.json({ ok: true });
});

router.post('/analytics/collect', analyticsLimiter, (req, res) => {
  const visitorId = sanitizeText(req.body?.visitorId || '', 64);
  const sessionToken = sanitizeText(req.body?.sessionToken || '', 64);
  const eventType = sanitizeText(req.body?.eventType || 'page_view', 48);
  const pagePath = sanitizeText(req.body?.pagePath || '/', 200);
  if (!visitorId || !sessionToken) return res.status(204).end();

  const now = new Date().toISOString();
  const existingSession = db.prepare('SELECT id, page_views FROM visitor_sessions WHERE session_token = ?').get(sessionToken) as
    | { id: string; page_views: number }
    | undefined;

  const sessionId = existingSession?.id || newId();
  if (!existingSession) {
    const priorVisits = db
      .prepare('SELECT id FROM visitor_sessions WHERE anonymous_visitor_id = ? LIMIT 1')
      .get(visitorId);

    const country = sanitizeText(
      (req.headers['cf-ipcountry'] as string) || (req.headers['x-vercel-ip-country'] as string) || 'IQ',
      10
    );
    const region = sanitizeText((req.headers['x-vercel-ip-country-region'] as string) || 'بغداد / العراق', 60);

    db.prepare(`
      INSERT INTO visitor_sessions (id, anonymous_visitor_id, session_token, started_at, last_seen_at, landing_page, referrer_source, utm_source, utm_medium, utm_campaign, country, region, city, device_type, os_name, browser_name, screen_size, connection_type, duration_seconds, page_views, is_returning, analytics_consent)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1, ?, ?)
    `).run(
      sessionId,
      visitorId,
      sessionToken,
      now,
      now,
      pagePath,
      sanitizeText(req.body?.referrer || 'direct', 150),
      sanitizeText(req.body?.utmSource || '', 60) || null,
      sanitizeText(req.body?.utmMedium || '', 60) || null,
      sanitizeText(req.body?.utmCampaign || '', 60) || null,
      country,
      region,
      sanitizeText(req.body?.city || '', 60) || null,
      sanitizeText(req.body?.deviceType || 'Desktop', 24),
      sanitizeText(req.body?.osName || 'Other', 32),
      sanitizeText(req.body?.browserName || 'Browser', 32),
      sanitizeText(req.body?.screenSize || '', 24),
      sanitizeText(req.body?.connectionType || '', 24),
      priorVisits ? 1 : 0,
      req.body?.analyticsConsent ? 1 : 0
    );
  } else {
    const durationAdd = Math.min(Number(req.body?.durationSeconds) || 0, 600);
    db.prepare(
      'UPDATE visitor_sessions SET last_seen_at = ?, page_views = page_views + ?, duration_seconds = duration_seconds + ? WHERE id = ?'
    ).run(now, eventType === 'page_view' ? 1 : 0, durationAdd, existingSession.id);
  }

  db.prepare(`
    INSERT INTO visitor_events (id, session_id, anonymous_visitor_id, event_type, page_path, previous_page, target_label, target_id, metadata, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    newId(),
    sessionId,
    visitorId,
    eventType,
    pagePath,
    sanitizeText(req.body?.previousPage || '', 200) || null,
    sanitizeText(req.body?.targetLabel || '', 120) || null,
    sanitizeText(req.body?.targetId || '', 80) || null,
    JSON.stringify({}),
    now
  );

  return res.status(204).end();
});

export default router;

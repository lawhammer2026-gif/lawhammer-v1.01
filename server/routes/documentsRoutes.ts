import { Router } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { z } from 'zod';
import { db, newId, recordAuditLog } from '../db/database';
import {
  LETTERHEAD_FS_PATH,
  PRIVATE_DOC_UPLOAD_DIR,
  nextDocumentNumber,
  recordDocumentApproval,
  recordDocumentAudit,
  syncLetterheadToSupabaseStorage,
} from '../db/documentsDb';
import { getDisbursementTable } from '../db/disbursementTableDb';
import { validateDisbursementTable } from '../../src/lib/disbursementTable';
import { requireAuth, requireRoles, sanitizeText } from '../security/middleware';
import { signAttachmentToken, verifyAttachmentToken } from '../security/crypto';
import { getSupabaseAdmin, isSupabaseConfigured } from '../services/supabaseClient';
import {
  DOCUMENT_CATEGORY_META,
  OFFICIAL_LETTERHEAD_PATH,
  amountToArabicWords,
  amountToEnglishWords,
  calculateClientFinancialSummary,
  canApproveFinancial,
  canApproveLegalDocument,
  computeReceiptBalances,
  findUnresolvedVariables,
  sanitizeRichHtml,
  type CurrencyCode,
  type DocumentCategory,
  type SequenceDocType,
} from '../../src/lib/documents';

const router = Router();

const ALLOWED_DOC_MIMES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/msword',
]);
const ALLOWED_DOC_EXTS = new Set(['.pdf', '.jpg', '.jpeg', '.png', '.webp', '.docx', '.doc']);

const docUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_DOC_MIMES.has(file.mimetype) || !ALLOWED_DOC_EXTS.has(ext)) {
      return cb(new Error('صيغة المرفق غير مدعومة. الصيغ المسموحة: PDF, JPG, PNG, WebP, DOC, DOCX.'));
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

// =========================================================================
// Signed Private Document Attachment Download (HMAC token, never public)
// =========================================================================
router.get('/attachments/download/:id', (req, res) => {
  const token = String(req.query.token || '');
  const verifiedId = verifyAttachmentToken(token);
  if (!verifiedId || verifiedId !== req.params.id) {
    return res.status(403).json({ error: 'رابط التنزيل غير صالح أو منتهي الصلاحية.' });
  }
  const att = db.prepare('SELECT * FROM document_attachments WHERE id = ?').get(verifiedId) as any;
  if (!att) return res.status(404).json({ error: 'المرفق غير موجود.' });

  const resolved = path.resolve(PRIVATE_DOC_UPLOAD_DIR, att.storage_path);
  if (!resolved.startsWith(PRIVATE_DOC_UPLOAD_DIR + path.sep) || !fs.existsSync(resolved)) {
    return res.status(404).json({ error: 'تعذر العثور على الملف.' });
  }
  res.setHeader('Content-Type', att.mime_type);
  res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(att.original_name)}"`);
  return res.sendFile(resolved);
});

// Protect all remaining endpoints under /api/admin/documents
router.use(requireAuth);

// =========================================================================
// Letterhead Info & Supabase Storage Sync
// =========================================================================
router.get('/letterhead', (_req, res) => {
  const exists = fs.existsSync(LETTERHEAD_FS_PATH);
  const stats = exists ? fs.statSync(LETTERHEAD_FS_PATH) : null;
  res.json({
    url: OFFICIAL_LETTERHEAD_PATH,
    storageBucket: 'official-document-assets',
    storagePath: 'letterhead/law_hammer_letterhead_A4.png',
    supabaseConfigured: isSupabaseConfigured(),
    filePresent: exists,
    fileSizeBytes: stats?.size || 0,
    paperSize: 'A4 (210 × 297 mm)',
    safeMarginsMm: { topMm: 56, bottomMm: 43, leftMm: 16, rightMm: 16 },
  });
});

router.post('/letterhead/sync-supabase', requireRoles('SUPER_ADMIN', 'DIRECTOR'), async (req, res) => {
  const result = await syncLetterheadToSupabaseStorage();
  recordDocumentAudit({
    entityType: 'letterhead',
    action: result.synced ? 'LETTERHEAD_SYNCED_SUPABASE' : 'LETTERHEAD_SYNC_SKIPPED',
    actorProfileId: req.authUser!.profileId,
    actorUsername: req.authUser!.username,
    actorRole: req.authUser!.role,
    details: result,
  });
  res.json(result);
});

// =========================================================================
// Editable Lookups (Receipt Reasons & Expense Types)
// =========================================================================
router.get('/lookups', (_req, res) => {
  const rows = db
    .prepare('SELECT * FROM document_lookup_items ORDER BY lookup_group ASC, display_order ASC, label_ar ASC')
    .all();
  res.json(rows);
});

router.post('/lookups', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN'), (req, res) => {
  const group = String(req.body?.lookup_group || '');
  const labelAr = sanitizeText(req.body?.label_ar, 160);
  const labelEn = sanitizeText(req.body?.label_en || '', 160);
  const fundBucket = req.body?.fund_bucket === 'client_trust_fund' ? 'client_trust_fund' : 'firm_fee';
  if (!['receipt_reason', 'expense_type', 'custom_category'].includes(group) || labelAr.length < 2) {
    return res.status(400).json({ error: 'بيانات القائمة غير صالحة.' });
  }
  const code = `custom_${crypto.randomBytes(4).toString('hex')}`;
  const id = newId();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO document_lookup_items (id, lookup_group, code, label_ar, label_en, fund_bucket, is_active, display_order, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 1, 99, ?, ?)`
  ).run(id, group, code, labelAr, labelEn, fundBucket, now, now);
  return res.status(201).json(db.prepare('SELECT * FROM document_lookup_items WHERE id = ?').get(id));
});

router.patch('/lookups/:id', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN'), (req, res) => {
  const existing = db.prepare('SELECT * FROM document_lookup_items WHERE id = ?').get(req.params.id) as any;
  if (!existing) return res.status(404).json({ error: 'العنصر غير موجود.' });
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE document_lookup_items SET label_ar = ?, label_en = ?, fund_bucket = ?, is_active = ?, updated_at = ? WHERE id = ?`
  ).run(
    sanitizeText(req.body?.label_ar ?? existing.label_ar, 160),
    sanitizeText(req.body?.label_en ?? existing.label_en, 160),
    req.body?.fund_bucket === 'client_trust_fund' ? 'client_trust_fund' : existing.fund_bucket,
    req.body?.is_active !== undefined ? (req.body.is_active ? 1 : 0) : existing.is_active,
    now,
    existing.id
  );
  res.json(db.prepare('SELECT * FROM document_lookup_items WHERE id = ?').get(existing.id));
});

// =========================================================================
// Unified Global Search across Clients, Cases, Contracts, Docs, Receipts, Vouchers
// =========================================================================
router.get('/search', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'LAWYER', 'ACCOUNTANT'), (req, res) => {
  const q = sanitizeText(String(req.query.q || ''), 100);
  if (!q) return res.json({ clients: [], documents: [], contracts: [], receipts: [], disbursements: [] });
  const like = `%${q}%`;
  const canFinance = ['SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'ACCOUNTANT'].includes(req.authUser!.role);

  const clients = db
    .prepare(
      `SELECT id, client_code, full_name, company_name, phone, client_type FROM clients
       WHERE deleted_at IS NULL AND (full_name LIKE ? OR company_name LIKE ? OR phone LIKE ? OR client_code LIKE ?)
       LIMIT 20`
    )
    .all(like, like, like, like);

  const documents =
    req.authUser!.role === 'ACCOUNTANT'
      ? []
      : db
          .prepare(
            `SELECT id, document_number, title, category, case_reference, status, document_date FROM legal_documents
             WHERE deleted_at IS NULL AND (document_number LIKE ? OR title LIKE ? OR case_reference LIKE ? OR recipient_name LIKE ?)
             LIMIT 20`
          )
          .all(like, like, like, like);

  const contracts = db
    .prepare(
      `SELECT id, contract_number, title, party_one_name, status, contract_date, fee_amount, currency FROM client_contracts
       WHERE deleted_at IS NULL AND (contract_number LIKE ? OR title LIKE ? OR party_one_name LIKE ? OR party_one_company LIKE ?)
       LIMIT 20`
    )
    .all(like, like, like, like);

  const receipts = canFinance
    ? db
        .prepare(
          `SELECT r.id, r.receipt_number, r.amount, r.currency, r.status, r.issue_date, c.full_name AS client_name
           FROM receipts r JOIN clients c ON c.id = r.client_id
           WHERE r.receipt_number LIKE ? OR c.full_name LIKE ? OR c.phone LIKE ?
           LIMIT 20`
        )
        .all(like, like, like)
    : [];

  const disbursements = canFinance
    ? db
        .prepare(
          `SELECT d.id, d.voucher_number, d.amount, d.currency, d.status, d.disbursement_date, d.beneficiary_name, c.full_name AS client_name
           FROM disbursement_vouchers d JOIN clients c ON c.id = d.client_id
           WHERE d.voucher_number LIKE ? OR d.beneficiary_name LIKE ? OR c.full_name LIKE ?
           LIMIT 20`
        )
        .all(like, like, like)
    : [];

  res.json({ clients, documents, contracts, receipts, disbursements });
});

// =========================================================================
// Clients Directory & Unified Client Dossier
// =========================================================================
const clientSchema = z.object({
  client_type: z.enum(['company', 'office', 'individual', 'organization']),
  full_name: z.string().min(2).max(160),
  company_name: z.string().max(180).optional().or(z.literal('')),
  registration_number: z.string().max(80).optional().or(z.literal('')),
  representative_name: z.string().max(160).optional().or(z.literal('')),
  representative_title: z.string().max(120).optional().or(z.literal('')),
  phone: z.string().min(6).max(40),
  email: z.string().email().optional().or(z.literal('')),
  governorate: z.string().max(80).optional().or(z.literal('')),
  address: z.string().max(260).optional().or(z.literal('')),
  notes: z.string().max(1000).optional().or(z.literal('')),
  linked_booking_id: z.string().optional().or(z.literal('')),
});

router.get('/clients', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'LAWYER', 'ACCOUNTANT'), (req, res) => {
  const q = sanitizeText(String(req.query.q || ''), 100);
  if (q) {
    const like = `%${q}%`;
    return res.json(
      db
        .prepare(
          `SELECT * FROM clients WHERE deleted_at IS NULL
           AND (full_name LIKE ? OR company_name LIKE ? OR phone LIKE ? OR client_code LIKE ?)
           ORDER BY created_at DESC LIMIT 200`
        )
        .all(like, like, like, like)
    );
  }
  res.json(db.prepare('SELECT * FROM clients WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 200').all());
});

router.post('/clients', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'LAWYER', 'ACCOUNTANT'), (req, res) => {
  const parsed = clientSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'بيانات العميل غير مكتملة أو غير صالحة.' });
  }
  const id = newId();
  const clientCode = nextDocumentNumber('DOC').replace('LH-DOC-', 'LH-CL-');
  const now = new Date().toISOString();
  const d = parsed.data;
  db.prepare(
    `INSERT INTO clients (id, client_code, client_type, full_name, company_name, registration_number, representative_name, representative_title, phone, email, governorate, address, notes, linked_booking_id, created_by, updated_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    clientCode,
    d.client_type,
    sanitizeText(d.full_name, 160),
    sanitizeText(d.company_name || '', 180) || null,
    sanitizeText(d.registration_number || '', 80) || null,
    sanitizeText(d.representative_name || '', 160) || null,
    sanitizeText(d.representative_title || '', 120) || null,
    sanitizeText(d.phone, 40),
    d.email || null,
    sanitizeText(d.governorate || '', 80) || null,
    sanitizeText(d.address || '', 260) || null,
    sanitizeText(d.notes || '', 1000) || null,
    d.linked_booking_id || null,
    req.authUser!.profileId,
    req.authUser!.profileId,
    now,
    now
  );
  recordDocumentAudit({
    entityType: 'clients',
    entityId: id,
    referenceNumber: clientCode,
    action: 'CLIENT_CREATED',
    actorProfileId: req.authUser!.profileId,
    actorUsername: req.authUser!.username,
    actorRole: req.authUser!.role,
  });
  return res.status(201).json(db.prepare('SELECT * FROM clients WHERE id = ?').get(id));
});

router.get('/clients/:id/dossier', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'LAWYER', 'ACCOUNTANT'), (req, res) => {
  const client = db.prepare('SELECT * FROM clients WHERE id = ? AND deleted_at IS NULL').get(req.params.id) as any;
  if (!client) return res.status(404).json({ error: 'ملف العميل غير موجود.' });

  const canFinance = ['SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'ACCOUNTANT'].includes(req.authUser!.role);
  const contracts = db
    .prepare('SELECT * FROM client_contracts WHERE client_id = ? AND deleted_at IS NULL ORDER BY created_at DESC')
    .all(client.id)
    .map((c: any) => ({ ...c, service_scope: parseJsonSafe(c.service_scope, []) }));
  const documents =
    req.authUser!.role === 'ACCOUNTANT'
      ? []
      : db
          .prepare('SELECT * FROM legal_documents WHERE client_id = ? AND deleted_at IS NULL ORDER BY created_at DESC')
          .all(client.id);
  const bookings = client.linked_booking_id
    ? db.prepare('SELECT id, reference_code, service_title, status, created_at FROM bookings WHERE id = ?').all(client.linked_booking_id)
    : db
        .prepare('SELECT id, reference_code, service_title, status, created_at FROM bookings WHERE phone = ? AND deleted_at IS NULL ORDER BY created_at DESC')
        .all(client.phone);

  const receipts = canFinance
    ? db.prepare('SELECT * FROM receipts WHERE client_id = ? ORDER BY created_at DESC').all(client.id)
    : [];
  const disbursements = canFinance
    ? db.prepare('SELECT * FROM disbursement_vouchers WHERE client_id = ? ORDER BY created_at DESC').all(client.id)
    : [];
  const transactions = canFinance
    ? db.prepare('SELECT * FROM client_transactions WHERE client_id = ? ORDER BY transaction_date DESC, created_at DESC').all(client.id)
    : [];
  const statements = canFinance
    ? db
        .prepare('SELECT * FROM client_account_statements WHERE client_id = ? ORDER BY created_at DESC')
        .all(client.id)
        .map((s: any) => ({ ...s, summary_json: parseJsonSafe(s.summary_json, {}) }))
    : [];
  const attachments = db
    .prepare(
      `SELECT * FROM document_attachments
       WHERE (entity_type = 'client' AND entity_id = ?)
          OR entity_id IN (SELECT id FROM legal_documents WHERE client_id = ?)
          OR entity_id IN (SELECT id FROM client_contracts WHERE client_id = ?)
          OR entity_id IN (SELECT id FROM disbursement_vouchers WHERE client_id = ?)
       ORDER BY created_at DESC`
    )
    .all(client.id, client.id, client.id, client.id)
    .map((a: any) => ({
      ...a,
      signedUrl: `/api/admin/documents/attachments/download/${a.id}?token=${encodeURIComponent(signAttachmentToken(a.id, 1800))}`,
    }));

  const financialSummary = canFinance ? calculateClientFinancialSummary(transactions as any[]) : null;
  const auditTrail = db
    .prepare('SELECT * FROM document_audit_logs WHERE entity_id = ? ORDER BY created_at DESC LIMIT 50')
    .all(client.id);

  res.json({
    client,
    contracts,
    documents,
    bookings,
    receipts,
    disbursements,
    transactions,
    statements,
    attachments,
    financialSummary,
    auditTrail,
  });
});

// =========================================================================
// Document Templates Management + Versions
// =========================================================================
router.get('/templates', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'LAWYER', 'ACCOUNTANT', 'EDITOR'), (_req, res) => {
  const rows = db
    .prepare('SELECT * FROM document_templates WHERE deleted_at IS NULL ORDER BY category ASC, created_at ASC')
    .all()
    .map((t: any) => ({
      ...t,
      margins_json: parseJsonSafe(t.margins_json, { topMm: 56, bottomMm: 43, leftMm: 16, rightMm: 16 }),
      required_fields: parseJsonSafe(t.required_fields, []),
      signature_config: parseJsonSafe(t.signature_config, { showLawyer: true, showDirector: true, showStamp: true }),
    }));
  res.json(rows);
});

router.post('/templates', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'EDITOR'), (req, res) => {
  const category = String(req.body?.category || 'custom') as DocumentCategory;
  if (!DOCUMENT_CATEGORY_META[category]) return res.status(400).json({ error: 'فئة المستند غير صالحة.' });
  const titleAr = sanitizeText(req.body?.title_ar, 180);
  if (titleAr.length < 2) return res.status(400).json({ error: 'عنوان القالب مطلوب.' });

  const id = newId();
  const code = `TPL-${category.toUpperCase().slice(0, 4)}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const now = new Date().toISOString();
  const bodyAr = sanitizeRichHtml(String(req.body?.body_template_ar || ''));
  const bodyEn = sanitizeRichHtml(String(req.body?.body_template_en || ''));
  const reqFields = Array.isArray(req.body?.required_fields) ? req.body.required_fields : [];
  const margins = req.body?.margins_json || { topMm: 56, bottomMm: 43, leftMm: 16, rightMm: 16 };
  const sigConfig = req.body?.signature_config || { showLawyer: true, showDirector: true, showStamp: true };

  db.prepare(
    `INSERT INTO document_templates (id, template_code, category, subtype, title_ar, title_en, language, paper_size, orientation, use_letterhead, letterhead_path, margins_json, body_template_ar, body_template_en, required_fields, signature_config, current_version, is_active, created_by, updated_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'A4', ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?, ?, ?, ?)`
  ).run(
    id,
    code,
    category,
    sanitizeText(req.body?.subtype || '', 80) || null,
    titleAr,
    sanitizeText(req.body?.title_en || '', 180),
    ['ar', 'en', 'bilingual'].includes(req.body?.language) ? req.body.language : 'bilingual',
    req.body?.orientation === 'landscape' ? 'landscape' : 'portrait',
    req.body?.use_letterhead === false ? 0 : 1,
    OFFICIAL_LETTERHEAD_PATH,
    JSON.stringify(margins),
    bodyAr,
    bodyEn,
    JSON.stringify(reqFields),
    JSON.stringify(sigConfig),
    req.authUser!.profileId,
    req.authUser!.profileId,
    now,
    now
  );
  db.prepare(
    `INSERT INTO document_template_versions (id, template_id, version_number, body_template_ar, body_template_en, required_fields, change_note, created_by, created_at)
     VALUES (?, ?, 1, ?, ?, ?, 'Created template', ?, ?)`
  ).run(newId(), id, bodyAr, bodyEn, JSON.stringify(reqFields), req.authUser!.profileId, now);

  recordDocumentAudit({
    entityType: 'document_templates',
    entityId: id,
    referenceNumber: code,
    action: 'TEMPLATE_CREATED',
    actorProfileId: req.authUser!.profileId,
    actorUsername: req.authUser!.username,
    actorRole: req.authUser!.role,
  });

  const saved = db.prepare('SELECT * FROM document_templates WHERE id = ?').get(id) as any;
  return res.status(201).json({
    ...saved,
    margins_json: parseJsonSafe(saved.margins_json, {}),
    required_fields: parseJsonSafe(saved.required_fields, []),
    signature_config: parseJsonSafe(saved.signature_config, {}),
  });
});

router.put('/templates/:id', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'EDITOR'), (req, res) => {
  const existing = db.prepare('SELECT * FROM document_templates WHERE id = ? AND deleted_at IS NULL').get(req.params.id) as any;
  if (!existing) return res.status(404).json({ error: 'القالب غير موجود.' });
  const now = new Date().toISOString();
  const nextVer = (existing.current_version || 1) + 1;
  const bodyAr = req.body?.body_template_ar !== undefined ? sanitizeRichHtml(String(req.body.body_template_ar)) : existing.body_template_ar;
  const bodyEn = req.body?.body_template_en !== undefined ? sanitizeRichHtml(String(req.body.body_template_en)) : existing.body_template_en;
  const reqFields = Array.isArray(req.body?.required_fields) ? JSON.stringify(req.body.required_fields) : existing.required_fields;

  db.prepare(
    `UPDATE document_templates SET
      title_ar = ?, title_en = ?, language = ?, orientation = ?, use_letterhead = ?,
      margins_json = ?, body_template_ar = ?, body_template_en = ?, required_fields = ?,
      signature_config = ?, current_version = ?, is_active = ?, updated_by = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    sanitizeText(req.body?.title_ar ?? existing.title_ar, 180),
    sanitizeText(req.body?.title_en ?? existing.title_en, 180),
    ['ar', 'en', 'bilingual'].includes(req.body?.language) ? req.body.language : existing.language,
    req.body?.orientation === 'landscape' ? 'landscape' : existing.orientation,
    req.body?.use_letterhead !== undefined ? (req.body.use_letterhead ? 1 : 0) : existing.use_letterhead,
    req.body?.margins_json ? JSON.stringify(req.body.margins_json) : existing.margins_json,
    bodyAr,
    bodyEn,
    reqFields,
    req.body?.signature_config ? JSON.stringify(req.body.signature_config) : existing.signature_config,
    nextVer,
    req.body?.is_active !== undefined ? (req.body.is_active ? 1 : 0) : existing.is_active,
    req.authUser!.profileId,
    now,
    existing.id
  );
  db.prepare(
    `INSERT INTO document_template_versions (id, template_id, version_number, body_template_ar, body_template_en, required_fields, change_note, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(newId(), existing.id, nextVer, bodyAr, bodyEn, reqFields, sanitizeText(req.body?.change_note || 'Updated template', 240), req.authUser!.profileId, now);

  res.json({ id: existing.id, current_version: nextVer });
});

router.get('/templates/:id/versions', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'EDITOR', 'LAWYER'), (req, res) => {
  res.json(
    db
      .prepare('SELECT * FROM document_template_versions WHERE template_id = ? ORDER BY version_number DESC')
      .all(req.params.id)
  );
});

// =========================================================================
// Contract Clauses Library (17 categories) + Versions
// =========================================================================
router.get('/clauses', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'LAWYER', 'ACCOUNTANT', 'EDITOR'), (_req, res) => {
  res.json(
    db
      .prepare('SELECT * FROM contract_clauses WHERE deleted_at IS NULL ORDER BY display_order ASC, created_at ASC')
      .all()
  );
});

router.post('/clauses', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'LAWYER', 'EDITOR'), (req, res) => {
  const titleAr = sanitizeText(req.body?.title_ar, 180);
  const bodyAr = sanitizeText(req.body?.body_ar, 6000);
  const categoryKey = sanitizeText(req.body?.category_key || 'client_special_terms', 80);
  if (titleAr.length < 2 || bodyAr.length < 5) {
    return res.status(400).json({ error: 'عنوان الشرط ونصه مطلوبان.' });
  }
  const id = newId();
  const code = `CL-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO contract_clauses (id, clause_code, category_key, title_ar, title_en, body_ar, body_en, is_default_selected, is_active, display_order, current_version, created_by, updated_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 1, ?, ?, ?, ?)`
  ).run(
    id,
    code,
    categoryKey,
    titleAr,
    sanitizeText(req.body?.title_en || '', 180),
    bodyAr,
    sanitizeText(req.body?.body_en || '', 6000),
    req.body?.is_default_selected ? 1 : 0,
    Number(req.body?.display_order) || 99,
    req.authUser!.profileId,
    req.authUser!.profileId,
    now,
    now
  );
  db.prepare(
    `INSERT INTO contract_clause_versions (id, clause_id, version_number, body_ar, body_en, change_note, created_by, created_at)
     VALUES (?, ?, 1, ?, ?, 'Created clause', ?, ?)`
  ).run(newId(), id, bodyAr, sanitizeText(req.body?.body_en || '', 6000), req.authUser!.profileId, now);

  res.status(201).json(db.prepare('SELECT * FROM contract_clauses WHERE id = ?').get(id));
});

router.put('/clauses/:id', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'LAWYER', 'EDITOR'), (req, res) => {
  const existing = db.prepare('SELECT * FROM contract_clauses WHERE id = ? AND deleted_at IS NULL').get(req.params.id) as any;
  if (!existing) return res.status(404).json({ error: 'الشرط غير موجود.' });
  const now = new Date().toISOString();
  const nextVer = (existing.current_version || 1) + 1;
  const bodyAr = sanitizeText(req.body?.body_ar ?? existing.body_ar, 6000);
  const bodyEn = sanitizeText(req.body?.body_en ?? existing.body_en, 6000);

  // IMPORTANT: Updating library clause creates a new version and NEVER mutates contract_selected_clauses snapshots!
  db.prepare(
    `UPDATE contract_clauses SET category_key = ?, title_ar = ?, title_en = ?, body_ar = ?, body_en = ?, is_default_selected = ?, is_active = ?, display_order = ?, current_version = ?, updated_by = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    sanitizeText(req.body?.category_key ?? existing.category_key, 80),
    sanitizeText(req.body?.title_ar ?? existing.title_ar, 180),
    sanitizeText(req.body?.title_en ?? existing.title_en, 180),
    bodyAr,
    bodyEn,
    req.body?.is_default_selected !== undefined ? (req.body.is_default_selected ? 1 : 0) : existing.is_default_selected,
    req.body?.is_active !== undefined ? (req.body.is_active ? 1 : 0) : existing.is_active,
    req.body?.display_order !== undefined ? Number(req.body.display_order) : existing.display_order,
    nextVer,
    req.authUser!.profileId,
    now,
    existing.id
  );
  db.prepare(
    `INSERT INTO contract_clause_versions (id, clause_id, version_number, body_ar, body_en, change_note, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(newId(), existing.id, nextVer, bodyAr, bodyEn, sanitizeText(req.body?.change_note || 'Updated clause text', 240), req.authUser!.profileId, now);

  recordDocumentAudit({
    entityType: 'contract_clauses',
    entityId: existing.id,
    referenceNumber: existing.clause_code,
    action: 'CLAUSE_UPDATED_NEW_VERSION',
    actorProfileId: req.authUser!.profileId,
    actorUsername: req.authUser!.username,
    actorRole: req.authUser!.role,
    details: { version: nextVer },
  });

  res.json(db.prepare('SELECT * FROM contract_clauses WHERE id = ?').get(existing.id));
});

// =========================================================================
// Legal Documents, Pleadings & Official Correspondence
// =========================================================================
router.get('/documents', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'LAWYER'), (req, res) => {
  const category = String(req.query.category || '');
  const status = String(req.query.status || '');
  const where: string[] = ['d.deleted_at IS NULL'];
  const params: any[] = [];
  if (category && category !== 'all') {
    where.push('d.category = ?');
    params.push(category);
  }
  if (status && status !== 'all') {
    where.push('d.status = ?');
    params.push(status);
  }
  const rows = db
    .prepare(
      `SELECT d.*, c.full_name AS client_name, c.phone AS client_phone
       FROM legal_documents d
       LEFT JOIN clients c ON c.id = d.client_id
       WHERE ${where.join(' AND ')}
       ORDER BY d.created_at DESC LIMIT 200`
    )
    .all(...params)
    .map((r: any) => ({ ...r, variables_json: parseJsonSafe(r.variables_json, {}) }));
  res.json(rows);
});

router.post('/documents', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'LAWYER'), (req, res) => {
  const category = String(req.body?.category || 'correspondence') as DocumentCategory;
  if (!DOCUMENT_CATEGORY_META[category]) return res.status(400).json({ error: 'فئة المستند غير صالحة.' });
  const title = sanitizeText(req.body?.title, 220);
  if (title.length < 2) return res.status(400).json({ error: 'عنوان المستند مطلوب.' });

  const id = newId();
  const now = new Date().toISOString();
  const bodyHtml = sanitizeRichHtml(String(req.body?.body_html || ''));
  const docDate = sanitizeText(req.body?.document_date || now.slice(0, 10), 20);
  const varsJson = req.body?.variables_json && typeof req.body.variables_json === 'object' ? req.body.variables_json : {};

  db.prepare(
    `INSERT INTO legal_documents (
      id, document_number, category, subtype, template_id, client_id, case_id, booking_id, assigned_lawyer_id,
      title, subject, language, document_date, recipient_entity, recipient_name, legal_capacity,
      case_reference, court_name, lawyer_name, director_name, facts_text, legal_reasons_text, relief_requests_text,
      body_html, variables_json, attachments_summary, use_letterhead, paper_orientation, show_stamp,
      status, current_version, created_by, updated_by, created_at, updated_at
    ) VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'draft', 1, ?, ?, ?, ?)`
  ).run(
    id,
    category,
    sanitizeText(req.body?.subtype || '', 80) || null,
    req.body?.template_id || null,
    req.body?.client_id || null,
    req.body?.case_id || null,
    req.body?.booking_id || null,
    req.body?.assigned_lawyer_id || null,
    title,
    sanitizeText(req.body?.subject || '', 260) || null,
    req.body?.language === 'en' ? 'en' : 'ar',
    docDate,
    sanitizeText(req.body?.recipient_entity || '', 200) || null,
    sanitizeText(req.body?.recipient_name || '', 200) || null,
    sanitizeText(req.body?.legal_capacity || '', 120) || null,
    sanitizeText(req.body?.case_reference || '', 100) || null,
    sanitizeText(req.body?.court_name || '', 200) || null,
    sanitizeText(req.body?.lawyer_name || req.authUser!.fullName, 160),
    sanitizeText(req.body?.director_name || '', 160) || null,
    sanitizeText(req.body?.facts_text || '', 10000) || null,
    sanitizeText(req.body?.legal_reasons_text || '', 10000) || null,
    sanitizeText(req.body?.relief_requests_text || '', 6000) || null,
    bodyHtml,
    JSON.stringify(varsJson),
    sanitizeText(req.body?.attachments_summary || '', 2000) || null,
    req.body?.use_letterhead === false ? 0 : 1,
    req.body?.paper_orientation === 'landscape' ? 'landscape' : 'portrait',
    req.authUser!.profileId,
    req.authUser!.profileId,
    now,
    now
  );

  db.prepare(
    `INSERT INTO legal_document_versions (id, document_id, version_number, title, body_html, variables_json, change_note, created_by, created_at)
     VALUES (?, ?, 1, ?, ?, ?, 'Initial draft', ?, ?)`
  ).run(newId(), id, title, bodyHtml, JSON.stringify(varsJson), req.authUser!.profileId, now);

  recordDocumentAudit({
    entityType: 'legal_documents',
    entityId: id,
    action: 'DOCUMENT_DRAFT_CREATED',
    actorProfileId: req.authUser!.profileId,
    actorUsername: req.authUser!.username,
    actorRole: req.authUser!.role,
    details: { category, title },
  });

  res.status(201).json(db.prepare('SELECT * FROM legal_documents WHERE id = ?').get(id));
});

router.put('/documents/:id', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'LAWYER'), (req, res) => {
  const existing = db.prepare('SELECT * FROM legal_documents WHERE id = ? AND deleted_at IS NULL').get(req.params.id) as any;
  if (!existing) return res.status(404).json({ error: 'المستند غير موجود.' });
  if (['issued', 'archived', 'cancelled'].includes(existing.status)) {
    return res.status(409).json({ error: 'لا يمكن تعديل مستند صادر أو مؤرشف أو ملغي مباشرةً.' });
  }
  const now = new Date().toISOString();
  const nextVer = (existing.current_version || 1) + 1;
  const title = sanitizeText(req.body?.title ?? existing.title, 220);
  const bodyHtml = req.body?.body_html !== undefined ? sanitizeRichHtml(String(req.body.body_html)) : existing.body_html;
  const varsJson =
    req.body?.variables_json && typeof req.body.variables_json === 'object'
      ? JSON.stringify(req.body.variables_json)
      : existing.variables_json;

  db.prepare(
    `UPDATE legal_documents SET
      title = ?, subject = ?, language = ?, document_date = ?, recipient_entity = ?, recipient_name = ?,
      legal_capacity = ?, case_reference = ?, court_name = ?, lawyer_name = ?, director_name = ?,
      facts_text = ?, legal_reasons_text = ?, relief_requests_text = ?, body_html = ?, variables_json = ?,
      attachments_summary = ?, use_letterhead = ?, paper_orientation = ?, client_id = ?, case_id = ?,
      current_version = ?, updated_by = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    title,
    sanitizeText(req.body?.subject ?? existing.subject ?? '', 260) || null,
    req.body?.language === 'en' ? 'en' : req.body?.language === 'ar' ? 'ar' : existing.language,
    sanitizeText(req.body?.document_date ?? existing.document_date, 20),
    sanitizeText(req.body?.recipient_entity ?? existing.recipient_entity ?? '', 200) || null,
    sanitizeText(req.body?.recipient_name ?? existing.recipient_name ?? '', 200) || null,
    sanitizeText(req.body?.legal_capacity ?? existing.legal_capacity ?? '', 120) || null,
    sanitizeText(req.body?.case_reference ?? existing.case_reference ?? '', 100) || null,
    sanitizeText(req.body?.court_name ?? existing.court_name ?? '', 200) || null,
    sanitizeText(req.body?.lawyer_name ?? existing.lawyer_name ?? '', 160),
    sanitizeText(req.body?.director_name ?? existing.director_name ?? '', 160) || null,
    sanitizeText(req.body?.facts_text ?? existing.facts_text ?? '', 10000) || null,
    sanitizeText(req.body?.legal_reasons_text ?? existing.legal_reasons_text ?? '', 10000) || null,
    sanitizeText(req.body?.relief_requests_text ?? existing.relief_requests_text ?? '', 6000) || null,
    bodyHtml,
    varsJson,
    sanitizeText(req.body?.attachments_summary ?? existing.attachments_summary ?? '', 2000) || null,
    req.body?.use_letterhead !== undefined ? (req.body.use_letterhead ? 1 : 0) : existing.use_letterhead,
    req.body?.paper_orientation === 'landscape' ? 'landscape' : existing.paper_orientation,
    req.body?.client_id !== undefined ? req.body.client_id || null : existing.client_id,
    req.body?.case_id !== undefined ? req.body.case_id || null : existing.case_id,
    nextVer,
    req.authUser!.profileId,
    now,
    existing.id
  );
  db.prepare(
    `INSERT INTO legal_document_versions (id, document_id, version_number, title, body_html, variables_json, change_note, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(newId(), existing.id, nextVer, title, bodyHtml, varsJson, sanitizeText(req.body?.change_note || 'Updated draft', 240), req.authUser!.profileId, now);

  res.json(db.prepare('SELECT * FROM legal_documents WHERE id = ?').get(existing.id));
});

router.post('/documents/:id/workflow', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'LAWYER'), (req, res) => {
  const existing = db.prepare('SELECT * FROM legal_documents WHERE id = ? AND deleted_at IS NULL').get(req.params.id) as any;
  if (!existing) return res.status(404).json({ error: 'المستند غير موجود.' });
  const targetStatus = String(req.body?.targetStatus || '');
  const comment = sanitizeText(req.body?.comment || '', 500);

  if (!['under_review', 'director_review', 'approved', 'issued', 'archived', 'cancelled', 'draft'].includes(targetStatus)) {
    return res.status(400).json({ error: 'الحالة المطلوبة غير صالحة.' });
  }

  if (['approved', 'issued', 'cancelled'].includes(targetStatus) && !canApproveLegalDocument(req.authUser!.role)) {
    return res.status(403).json({ error: 'اعتماد أو إصدار أو إلغاء المستند الرسمي يتطلب صلاحية المدير أو الإدارة.' });
  }

  if (targetStatus === 'cancelled' && comment.length < 3) {
    return res.status(400).json({ error: 'يجب ذكر سبب واضح عند إلغاء المستند.' });
  }

  // Block issuing/approving if unresolved {{variables}} remain inside body!
  if (targetStatus === 'approved' || targetStatus === 'issued') {
    const unresolved = findUnresolvedVariables(`${existing.body_html || ''} ${existing.facts_text || ''} ${existing.legal_reasons_text || ''} ${existing.relief_requests_text || ''}`);
    if (unresolved.length > 0) {
      return res.status(400).json({
        error: `لا يمكن اعتماد المستند مع وجود حقول ديناميكية غير مكتملة: ${unresolved.join(', ')}`,
        unresolved,
      });
    }

    // Block approving/issuing empty or invalid disbursement schedule tables
    if (existing.category === 'disbursement_schedule') {
      const tableRecord = getDisbursementTable(existing.id);
      const tableIssues = validateDisbursementTable(tableRecord.rows, tableRecord.settings, {
        requireNonEmpty: true,
      });
      if (tableIssues.length > 0) {
        return res.status(409).json({
          error: tableIssues[0].messageAr,
          issues: tableIssues,
        });
      }
    }
  }

  const now = new Date().toISOString();
  let docNumber: string | null = existing.document_number;
  if ((targetStatus === 'approved' || targetStatus === 'issued') && !docNumber) {
    const meta = DOCUMENT_CATEGORY_META[existing.category as DocumentCategory];
    const seqType: SequenceDocType = meta?.seqCode || 'DOC';
    docNumber = nextDocumentNumber(seqType);
  }

  const showStamp = targetStatus === 'approved' || targetStatus === 'issued' ? 1 : existing.show_stamp;
  db.prepare(
    `UPDATE legal_documents SET status = ?, document_number = ?, show_stamp = ?, cancel_reason = ?, approved_by = ?, approved_at = ?, updated_by = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    targetStatus,
    docNumber,
    showStamp,
    targetStatus === 'cancelled' ? comment : existing.cancel_reason,
    ['approved', 'issued'].includes(targetStatus) ? req.authUser!.profileId : existing.approved_by,
    ['approved', 'issued'].includes(targetStatus) ? now : existing.approved_at,
    req.authUser!.profileId,
    now,
    existing.id
  );

  recordDocumentApproval({
    entityType: 'legal_documents',
    entityId: existing.id,
    fromStatus: existing.status,
    toStatus: targetStatus,
    decision: targetStatus === 'cancelled' ? 'cancel' : targetStatus === 'issued' ? 'issue' : targetStatus === 'approved' ? 'approve' : 'submit',
    comment,
    actorProfileId: req.authUser!.profileId,
    actorUsername: req.authUser!.username,
    actorRole: req.authUser!.role,
  });

  recordDocumentAudit({
    entityType: 'legal_documents',
    entityId: existing.id,
    referenceNumber: docNumber,
    action: `DOCUMENT_${targetStatus.toUpperCase()}`,
    actorProfileId: req.authUser!.profileId,
    actorUsername: req.authUser!.username,
    actorRole: req.authUser!.role,
    details: { fromStatus: existing.status, toStatus: targetStatus, comment },
  });

  res.json(db.prepare('SELECT * FROM legal_documents WHERE id = ?').get(existing.id));
});

router.post('/documents/:id/print-log', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'LAWYER'), (req, res) => {
  const existing = db.prepare('SELECT * FROM legal_documents WHERE id = ?').get(req.params.id) as any;
  if (!existing) return res.status(404).json({ error: 'المستند غير موجود.' });
  const now = new Date().toISOString();
  db.prepare('UPDATE legal_documents SET printed_count = printed_count + 1, last_printed_at = ? WHERE id = ?').run(now, existing.id);
  recordDocumentApproval({
    entityType: 'legal_documents',
    entityId: existing.id,
    fromStatus: existing.status,
    toStatus: existing.status,
    decision: 'print',
    comment: req.body?.mode === 'white_paper' ? 'Printed on plain white paper' : 'Printed with official letterhead',
    actorProfileId: req.authUser!.profileId,
    actorUsername: req.authUser!.username,
    actorRole: req.authUser!.role,
  });
  res.json({ ok: true, printed_count: (existing.printed_count || 0) + 1 });
});

// =========================================================================
// Contracts & Engagement Agreements (With Immutable Clause Snapshotting!)
// =========================================================================
router.get('/contracts', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'LAWYER', 'ACCOUNTANT'), (_req, res) => {
  const rows = db
    .prepare(
      `SELECT ct.*, c.full_name AS client_name, c.phone AS client_phone
       FROM client_contracts ct
       JOIN clients c ON c.id = ct.client_id
       WHERE ct.deleted_at IS NULL
       ORDER BY ct.created_at DESC LIMIT 200`
    )
    .all()
    .map((r: any) => ({
      ...r,
      service_scope: parseJsonSafe(r.service_scope, []),
      payment_schedule: parseJsonSafe(r.payment_schedule, []),
      witnesses_json: parseJsonSafe(r.witnesses_json, []),
      selected_clauses: db
        .prepare('SELECT * FROM contract_selected_clauses WHERE contract_id = ? ORDER BY display_order ASC')
        .all(r.id),
    }));
  res.json(rows);
});

router.post('/contracts', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'LAWYER'), (req, res) => {
  const clientId = String(req.body?.client_id || '');
  const client = db.prepare('SELECT * FROM clients WHERE id = ? AND deleted_at IS NULL').get(clientId) as any;
  if (!client) return res.status(400).json({ error: 'يرجى اختيار عميل مسجل لإعداد العقد.' });

  const title = sanitizeText(req.body?.title || 'عقد تقديم خدمات قانونية', 220);
  const subject = sanitizeText(req.body?.subject || title, 300);
  const feeAmount = Math.max(0, Number(req.body?.fee_amount) || 0);
  const currency: CurrencyCode = req.body?.currency === 'USD' ? 'USD' : 'IQD';
  const id = newId();
  const now = new Date().toISOString();
  const contractDate = sanitizeText(req.body?.contract_date || now.slice(0, 10), 20);
  const clausesInput = Array.isArray(req.body?.clauses) ? req.body.clauses : [];

  db.exec('BEGIN IMMEDIATE;');
  try {
    db.prepare(
      `INSERT INTO client_contracts (
        id, contract_number, client_id, case_id, template_id, title, language, contract_date, execution_place,
        party_one_type, party_one_name, party_one_company, party_one_reg_no, party_one_rep_name, party_one_rep_title,
        party_one_contact, party_one_address, party_two_rep_name, party_two_rep_title, subject, service_scope,
        custom_scope, start_date, end_date, fee_amount, currency, payment_method, payment_schedule, witnesses_json,
        use_letterhead, status, is_frozen_snapshot, renewed_from_id, created_by, updated_by, created_at, updated_at
      ) VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', 0, ?, ?, ?, ?, ?)`
    ).run(
      id,
      client.id,
      req.body?.case_id || null,
      req.body?.template_id || null,
      title,
      req.body?.language === 'en' ? 'en' : 'ar',
      contractDate,
      sanitizeText(req.body?.execution_place || 'بغداد — جمهورية العراق', 160),
      client.client_type,
      sanitizeText(req.body?.party_one_name || client.full_name, 180),
      sanitizeText(req.body?.party_one_company || client.company_name || '', 180) || null,
      sanitizeText(req.body?.party_one_reg_no || client.registration_number || '', 80) || null,
      sanitizeText(req.body?.party_one_rep_name || client.representative_name || client.full_name, 160),
      sanitizeText(req.body?.party_one_rep_title || client.representative_title || '', 120) || null,
      sanitizeText(req.body?.party_one_contact || client.phone, 120),
      sanitizeText(req.body?.party_one_address || client.address || '', 260) || null,
      sanitizeText(req.body?.party_two_rep_name || 'عبدالحميد خليل محمد', 160),
      sanitizeText(req.body?.party_two_rep_title || 'المدير العام', 120),
      subject,
      JSON.stringify(Array.isArray(req.body?.service_scope) ? req.body.service_scope : []),
      sanitizeText(req.body?.custom_scope || '', 2000) || null,
      sanitizeText(req.body?.start_date || contractDate, 20),
      sanitizeText(req.body?.end_date || '', 20) || null,
      feeAmount,
      currency,
      sanitizeText(req.body?.payment_method || 'bank_transfer', 40),
      JSON.stringify(Array.isArray(req.body?.payment_schedule) ? req.body.payment_schedule : []),
      JSON.stringify(Array.isArray(req.body?.witnesses_json) ? req.body.witnesses_json : []),
      req.body?.use_letterhead === false ? 0 : 1,
      req.body?.renewed_from_id || null,
      req.authUser!.profileId,
      req.authUser!.profileId,
      now,
      now
    );

    // Save independent snapshot copy of every selected clause text inside the contract!
    const insClause = db.prepare(
      `INSERT INTO contract_selected_clauses (id, contract_id, source_clause_id, source_version, category_key, title_ar, title_en, body_ar, body_en, display_order, is_custom, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    clausesInput.forEach((cl: any, idx: number) => {
      insClause.run(
        newId(),
        id,
        cl.source_clause_id || cl.id || null,
        cl.current_version || cl.source_version || 1,
        sanitizeText(cl.category_key || 'client_special_terms', 80),
        sanitizeText(cl.title_ar || '', 180),
        sanitizeText(cl.title_en || '', 180),
        sanitizeText(cl.body_ar || '', 6000),
        sanitizeText(cl.body_en || '', 6000),
        idx + 1,
        cl.is_custom ? 1 : 0,
        now
      );
    });
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  recordDocumentAudit({
    entityType: 'client_contracts',
    entityId: id,
    action: 'CONTRACT_DRAFT_CREATED',
    actorProfileId: req.authUser!.profileId,
    actorUsername: req.authUser!.username,
    actorRole: req.authUser!.role,
  });

  const saved = db.prepare('SELECT * FROM client_contracts WHERE id = ?').get(id) as any;
  res.status(201).json({
    ...saved,
    selected_clauses: db.prepare('SELECT * FROM contract_selected_clauses WHERE contract_id = ? ORDER BY display_order ASC').all(id),
  });
});

router.post('/contracts/:id/workflow', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'LAWYER'), (req, res) => {
  const existing = db.prepare('SELECT * FROM client_contracts WHERE id = ? AND deleted_at IS NULL').get(req.params.id) as any;
  if (!existing) return res.status(404).json({ error: 'العقد غير موجود.' });
  const targetStatus = String(req.body?.targetStatus || '');
  const allowed = [
    'draft',
    'pending_review',
    'pending_client_approval',
    'ready_for_signature',
    'signed',
    'active',
    'expired',
    'terminated',
    'cancelled',
  ];
  if (!allowed.includes(targetStatus)) return res.status(400).json({ error: 'حالة العقد غير صالحة.' });

  const needsDirector = ['ready_for_signature', 'signed', 'active', 'terminated', 'cancelled'].includes(targetStatus);
  if (needsDirector && !['SUPER_ADMIN', 'DIRECTOR'].includes(req.authUser!.role)) {
    return res.status(403).json({ error: 'اعتماد العقد أو تفعيله أو إنهاؤه يتطلب صلاحية المدير العام.' });
  }

  const comment = sanitizeText(req.body?.comment || '', 500);
  if (targetStatus === 'cancelled' && comment.length < 3) {
    return res.status(400).json({ error: 'يجب ذكر سبب الإلغاء.' });
  }

  const now = new Date().toISOString();
  let contractNumber = existing.contract_number as string | null;
  if (['ready_for_signature', 'signed', 'active'].includes(targetStatus) && !contractNumber) {
    contractNumber = nextDocumentNumber('CON');
  }
  const freeze = ['ready_for_signature', 'signed', 'active'].includes(targetStatus) ? 1 : existing.is_frozen_snapshot;

  db.exec('BEGIN IMMEDIATE;');
  try {
    db.prepare(
      `UPDATE client_contracts SET status = ?, contract_number = ?, is_frozen_snapshot = ?, cancel_reason = ?, approved_by = ?, approved_at = ?, updated_by = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      targetStatus,
      contractNumber,
      freeze,
      targetStatus === 'cancelled' ? comment : existing.cancel_reason,
      needsDirector ? req.authUser!.profileId : existing.approved_by,
      needsDirector ? now : existing.approved_at,
      req.authUser!.profileId,
      now,
      existing.id
    );

    // When contract becomes signed or active, record the agreed firm fee ONCE in the client ledger
    if (['signed', 'active'].includes(targetStatus) && existing.fee_amount > 0) {
      const existsTx = db
        .prepare("SELECT id FROM client_transactions WHERE reference_type = 'contract_fee_agreed' AND reference_id = ?")
        .get(existing.id);
      if (!existsTx) {
        db.prepare(
          `INSERT INTO client_transactions (id, client_id, contract_id, case_id, transaction_type, reference_type, reference_id, reference_number, transaction_date, description, amount, currency, status, created_by, created_at)
           VALUES (?, ?, ?, ?, 'fee_agreed', 'contract_fee_agreed', ?, ?, ?, ?, ?, ?, 'approved', ?, ?)`
        ).run(
          newId(),
          existing.client_id,
          existing.id,
          existing.case_id || null,
          existing.id,
          contractNumber,
          existing.contract_date,
          `أتعاب متفق عليها بموجب العقد ${contractNumber || existing.title}`,
          existing.fee_amount,
          existing.currency,
          req.authUser!.profileId,
          now
        );
      }
    }
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  recordDocumentApproval({
    entityType: 'client_contracts',
    entityId: existing.id,
    fromStatus: existing.status,
    toStatus: targetStatus,
    decision: targetStatus === 'cancelled' ? 'cancel' : needsDirector ? 'approve' : 'submit',
    comment,
    actorProfileId: req.authUser!.profileId,
    actorUsername: req.authUser!.username,
    actorRole: req.authUser!.role,
  });

  recordDocumentAudit({
    entityType: 'client_contracts',
    entityId: existing.id,
    referenceNumber: contractNumber,
    action: `CONTRACT_${targetStatus.toUpperCase()}`,
    actorProfileId: req.authUser!.profileId,
    actorUsername: req.authUser!.username,
    actorRole: req.authUser!.role,
    details: { fromStatus: existing.status, toStatus: targetStatus, comment },
  });

  res.json(db.prepare('SELECT * FROM client_contracts WHERE id = ?').get(existing.id));
});

// =========================================================================
// Cash Receipts (LH-REC-YYYY-00001) — Immutable once issued!
// =========================================================================
router.get('/receipts', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'ACCOUNTANT'), (_req, res) => {
  res.json(
    db
      .prepare(
        `SELECT r.*, c.full_name AS client_name, c.client_type, c.phone AS client_phone,
                ct.contract_number
         FROM receipts r
         JOIN clients c ON c.id = r.client_id
         LEFT JOIN client_contracts ct ON ct.id = r.contract_id
         ORDER BY r.created_at DESC LIMIT 200`
      )
      .all()
  );
});

router.post('/receipts', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'ACCOUNTANT'), (req, res) => {
  const clientId = String(req.body?.client_id || '');
  const client = db.prepare('SELECT * FROM clients WHERE id = ? AND deleted_at IS NULL').get(clientId) as any;
  if (!client) return res.status(400).json({ error: 'يرجى اختيار عميل مسجل.' });

  const amount = Number(req.body?.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ error: 'يرجى إدخال مبلغ صحيح أكبر من صفر.' });
  }
  const currency: CurrencyCode = req.body?.currency === 'USD' ? 'USD' : 'IQD';
  const fundBucket = req.body?.fund_bucket === 'client_trust_fund' ? 'client_trust_fund' : 'firm_fee';
  const contractId = req.body?.contract_id || null;
  const issueDate = sanitizeText(req.body?.issue_date || new Date().toISOString().slice(0, 10), 20);
  const receiptNumber = nextDocumentNumber('REC');
  const now = new Date().toISOString();
  const id = newId();

  // Compute previous & remaining balances against contract or agreed fees (excluding cancelled/reversed)
  let agreedTotal = 0;
  let priorPaid = 0;
  if (contractId) {
    const contract = db.prepare('SELECT fee_amount, currency FROM client_contracts WHERE id = ?').get(contractId) as any;
    if (contract && contract.currency === currency) agreedTotal = Number(contract.fee_amount) || 0;
    const paidRow = db
      .prepare(
        "SELECT COALESCE(SUM(amount), 0) AS total FROM receipts WHERE contract_id = ? AND currency = ? AND fund_bucket = 'firm_fee' AND status NOT IN ('cancelled','reversed')"
      )
      .get(contractId, currency) as any;
    priorPaid = Number(paidRow?.total) || 0;
  } else {
    const txRows = db
      .prepare('SELECT * FROM client_transactions WHERE client_id = ? AND currency = ?')
      .all(client.id, currency) as any[];
    const summary = calculateClientFinancialSummary(txRows);
    agreedTotal = summary.totalAgreedFees;
    priorPaid = summary.totalFeeReceipts;
  }

  const { previousBalance, remainingBalance } =
    fundBucket === 'firm_fee'
      ? computeReceiptBalances(agreedTotal, priorPaid, amount)
      : { previousBalance: 0, remainingBalance: 0 };

  const wordsAr = amountToArabicWords(amount, currency);
  const wordsEn = amountToEnglishWords(amount, currency);
  const shouldIssue = req.body?.issue_immediately === true && canApproveFinancial(req.authUser!.role);
  const status = shouldIssue ? 'issued' : 'draft';

  db.exec('BEGIN IMMEDIATE;');
  try {
    db.prepare(
      `INSERT INTO receipts (
        id, receipt_number, issue_date, client_id, contract_id, case_id, fund_bucket, amount, currency,
        amount_words_ar, amount_words_en, payment_method, receipt_reason, description, period_label,
        previous_balance, remaining_balance, received_by_name, accountant_name, language, status,
        approved_by, approved_at, use_letterhead, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      receiptNumber,
      issueDate,
      client.id,
      contractId,
      req.body?.case_id || null,
      fundBucket,
      amount,
      currency,
      wordsAr,
      wordsEn,
      ['cash', 'bank_transfer', 'cheque', 'electronic', 'other'].includes(req.body?.payment_method) ? req.body.payment_method : 'cash',
      sanitizeText(req.body?.receipt_reason || 'أتعاب استشارة قانونية', 180),
      sanitizeText(req.body?.description || '', 800) || null,
      sanitizeText(req.body?.period_label || '', 120) || null,
      previousBalance,
      remainingBalance,
      sanitizeText(req.body?.received_by_name || req.authUser!.fullName, 160),
      sanitizeText(req.body?.accountant_name || req.authUser!.fullName, 160),
      req.body?.language === 'en' ? 'en' : 'ar',
      status,
      shouldIssue ? req.authUser!.profileId : null,
      shouldIssue ? now : null,
      req.body?.use_letterhead === false ? 0 : 1,
      req.authUser!.profileId,
      now,
      now
    );

    if (shouldIssue) {
      db.prepare(
        `INSERT INTO client_transactions (id, client_id, contract_id, case_id, transaction_type, reference_type, reference_id, reference_number, transaction_date, description, amount, currency, status, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, 'receipt', ?, ?, ?, ?, ?, ?, 'issued', ?, ?)`
      ).run(
        newId(),
        client.id,
        contractId,
        req.body?.case_id || null,
        fundBucket === 'client_trust_fund' ? 'client_fund_received' : 'fee_receipt',
        id,
        receiptNumber,
        issueDate,
        `${sanitizeText(req.body?.receipt_reason || 'وصل قبض', 180)} — ${receiptNumber}`,
        amount,
        currency,
        req.authUser!.profileId,
        now
      );
    }
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  recordDocumentAudit({
    entityType: 'receipts',
    entityId: id,
    referenceNumber: receiptNumber,
    action: shouldIssue ? 'RECEIPT_ISSUED' : 'RECEIPT_DRAFT_CREATED',
    actorProfileId: req.authUser!.profileId,
    actorUsername: req.authUser!.username,
    actorRole: req.authUser!.role,
    details: { amount, currency, fundBucket, remainingBalance },
  });

  res.status(201).json(db.prepare('SELECT * FROM receipts WHERE id = ?').get(id));
});

router.post('/receipts/:id/workflow', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ACCOUNTANT'), (req, res) => {
  const existing = db.prepare('SELECT * FROM receipts WHERE id = ?').get(req.params.id) as any;
  if (!existing) return res.status(404).json({ error: 'وصل القبض غير موجود.' });
  const targetStatus = String(req.body?.targetStatus || '');
  const reason = sanitizeText(req.body?.reason || '', 500);

  if (['issued', 'reversed', 'cancelled'].includes(targetStatus) && !canApproveFinancial(req.authUser!.role)) {
    return res.status(403).json({ error: 'اعتماد أو إلغاء أو عكس وصل القبض يتطلب صلاحية المدير العام أو السوبر أدمن.' });
  }
  if (['reversed', 'cancelled'].includes(targetStatus) && reason.length < 3) {
    return res.status(400).json({ error: 'لا يُسمح بتعديل مبلغ وصل معتمد بصمت؛ يرجى إدخال سبب الإلغاء أو العكس.' });
  }

  const now = new Date().toISOString();
  db.exec('BEGIN IMMEDIATE;');
  try {
    db.prepare(
      `UPDATE receipts SET status = ?, reversal_reason = ?, reversed_by = ?, reversed_at = ?, approved_by = ?, approved_at = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      targetStatus,
      ['reversed', 'cancelled'].includes(targetStatus) ? reason : existing.reversal_reason,
      ['reversed', 'cancelled'].includes(targetStatus) ? req.authUser!.profileId : existing.reversed_by,
      ['reversed', 'cancelled'].includes(targetStatus) ? now : existing.reversed_at,
      targetStatus === 'issued' ? req.authUser!.profileId : existing.approved_by,
      targetStatus === 'issued' ? now : existing.approved_at,
      now,
      existing.id
    );

    if (targetStatus === 'issued') {
      const existsTx = db
        .prepare("SELECT id FROM client_transactions WHERE reference_type = 'receipt' AND reference_id = ?")
        .get(existing.id);
      if (!existsTx) {
        db.prepare(
          `INSERT INTO client_transactions (id, client_id, contract_id, case_id, transaction_type, reference_type, reference_id, reference_number, transaction_date, description, amount, currency, status, created_by, created_at)
           VALUES (?, ?, ?, ?, ?, 'receipt', ?, ?, ?, ?, ?, ?, 'issued', ?, ?)`
        ).run(
          newId(),
          existing.client_id,
          existing.contract_id || null,
          existing.case_id || null,
          existing.fund_bucket === 'client_trust_fund' ? 'client_fund_received' : 'fee_receipt',
          existing.id,
          existing.receipt_number,
          existing.issue_date,
          `${existing.receipt_reason} — ${existing.receipt_number}`,
          existing.amount,
          existing.currency,
          req.authUser!.profileId,
          now
        );
      }
    }

    if (targetStatus === 'reversed' || targetStatus === 'cancelled') {
      db.prepare("UPDATE client_transactions SET status = ? WHERE reference_type = 'receipt' AND reference_id = ?").run(
        targetStatus,
        existing.id
      );
      // Record immutable reversal audit transaction
      db.prepare(
        `INSERT INTO client_transactions (id, client_id, contract_id, case_id, transaction_type, reference_type, reference_id, reference_number, transaction_date, description, amount, currency, status, created_by, created_at)
         VALUES (?, ?, ?, ?, 'reversal', 'receipt_reversal', ?, ?, ?, ?, ?, ?, 'issued', ?, ?)`
      ).run(
        newId(),
        existing.client_id,
        existing.contract_id || null,
        existing.case_id || null,
        existing.id,
        existing.receipt_number,
        now.slice(0, 10),
        `عكس / إلغاء الوصل ${existing.receipt_number}: ${reason}`,
        existing.amount,
        existing.currency,
        req.authUser!.profileId,
        now
      );
    }
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  recordDocumentApproval({
    entityType: 'receipts',
    entityId: existing.id,
    fromStatus: existing.status,
    toStatus: targetStatus,
    decision: targetStatus === 'reversed' ? 'reverse' : targetStatus === 'cancelled' ? 'cancel' : 'issue',
    comment: reason,
    actorProfileId: req.authUser!.profileId,
    actorUsername: req.authUser!.username,
    actorRole: req.authUser!.role,
  });
  recordDocumentAudit({
    entityType: 'receipts',
    entityId: existing.id,
    referenceNumber: existing.receipt_number,
    action: `RECEIPT_${targetStatus.toUpperCase()}`,
    actorProfileId: req.authUser!.profileId,
    actorUsername: req.authUser!.username,
    actorRole: req.authUser!.role,
    details: { reason, originalAmount: existing.amount, currency: existing.currency },
  });
  recordAuditLog({
    actorProfileId: req.authUser!.profileId,
    actorUsername: req.authUser!.username,
    actorRole: req.authUser!.role,
    action: `RECEIPT_${targetStatus.toUpperCase()}`,
    entityType: 'receipts',
    entityId: existing.id,
    ipAddress: req.ip,
    outcome: 'success',
    details: { receiptNumber: existing.receipt_number, reason },
  });

  res.json(db.prepare('SELECT * FROM receipts WHERE id = ?').get(existing.id));
});

// =========================================================================
// Disbursement Vouchers (LH-DIS-YYYY-00001) — Internal Voucher ≠ Gov Receipt
// =========================================================================
router.get('/disbursements', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'LAWYER', 'ACCOUNTANT'), (req, res) => {
  const isLawyerOnly = req.authUser!.role === 'LAWYER';
  const rows = db
    .prepare(
      `SELECT d.*, c.full_name AS client_name, c.phone AS client_phone
       FROM disbursement_vouchers d
       JOIN clients c ON c.id = d.client_id
       ${isLawyerOnly ? 'WHERE d.created_by = ?' : ''}
       ORDER BY d.created_at DESC LIMIT 200`
    )
    .all(...(isLawyerOnly ? [req.authUser!.profileId] : []))
    .map((d: any) => ({
      ...d,
      govAttachment: d.gov_receipt_attachment_id
        ? {
            id: d.gov_receipt_attachment_id,
            signedUrl: `/api/admin/documents/attachments/download/${d.gov_receipt_attachment_id}?token=${encodeURIComponent(signAttachmentToken(d.gov_receipt_attachment_id, 1800))}`,
          }
        : null,
    }));
  res.json(rows);
});

router.post('/disbursements', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'LAWYER', 'ACCOUNTANT'), (req, res) => {
  const clientId = String(req.body?.client_id || '');
  const client = db.prepare('SELECT * FROM clients WHERE id = ? AND deleted_at IS NULL').get(clientId) as any;
  if (!client) return res.status(400).json({ error: 'يرجى اختيار عميل مسجل.' });

  const amount = Number(req.body?.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ error: 'يرجى إدخال مبلغ صحيح أكبر من صفر.' });
  }
  const currency: CurrencyCode = req.body?.currency === 'USD' ? 'USD' : 'IQD';
  const voucherNumber = nextDocumentNumber('DIS');
  const now = new Date().toISOString();
  const id = newId();
  const disbursementDate = sanitizeText(req.body?.disbursement_date || now.slice(0, 10), 20);

  db.prepare(
    `INSERT INTO disbursement_vouchers (
      id, voucher_number, disbursement_date, client_id, contract_id, case_id,
      beneficiary_name, government_entity, expense_type, description, amount, currency,
      amount_words_ar, amount_words_en, payment_method, executed_by_name, approved_by_name,
      visible_to_client, is_internal_voucher_notice, gov_receipt_attachment_id, language,
      status, use_letterhead, created_by, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, 1, ?, ?, 'draft', ?, ?, ?, ?)`
  ).run(
    id,
    voucherNumber,
    disbursementDate,
    client.id,
    req.body?.contract_id || null,
    req.body?.case_id || null,
    sanitizeText(req.body?.beneficiary_name || '', 180) || 'الجهة الحكومية المختصة',
    sanitizeText(req.body?.government_entity || '', 180) || null,
    sanitizeText(req.body?.expense_type || 'رسوم المحاكم', 140),
    sanitizeText(req.body?.description || '', 1000) || 'مصروف رسمي قيد التوثيق',
    amount,
    currency,
    amountToArabicWords(amount, currency),
    amountToEnglishWords(amount, currency),
    ['cash', 'bank_transfer', 'electronic', 'other'].includes(req.body?.payment_method) ? req.body.payment_method : 'cash',
    sanitizeText(req.body?.executed_by_name || req.authUser!.fullName, 160),
    req.body?.visible_to_client === false ? 0 : 1,
    req.body?.gov_receipt_attachment_id || null,
    req.body?.language === 'en' ? 'en' : 'ar',
    req.body?.use_letterhead === false ? 0 : 1,
    req.authUser!.profileId,
    now,
    now
  );

  recordDocumentAudit({
    entityType: 'disbursement_vouchers',
    entityId: id,
    referenceNumber: voucherNumber,
    action: 'DISBURSEMENT_DRAFT_CREATED',
    actorProfileId: req.authUser!.profileId,
    actorUsername: req.authUser!.username,
    actorRole: req.authUser!.role,
    details: { amount, currency, expense_type: req.body?.expense_type },
  });

  res.status(201).json(db.prepare('SELECT * FROM disbursement_vouchers WHERE id = ?').get(id));
});

router.post('/disbursements/:id/workflow', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ACCOUNTANT'), (req, res) => {
  const existing = db.prepare('SELECT * FROM disbursement_vouchers WHERE id = ?').get(req.params.id) as any;
  if (!existing) return res.status(404).json({ error: 'وصل الصرف غير موجود.' });
  const targetStatus = String(req.body?.targetStatus || '');
  const reason = sanitizeText(req.body?.reason || '', 500);

  if (['approved', 'paid', 'reversed', 'cancelled'].includes(targetStatus) && !canApproveFinancial(req.authUser!.role)) {
    return res.status(403).json({ error: 'اعتماد الصرف أو إلغاؤه يتطلب صلاحية المدير العام أو السوبر أدمن.' });
  }
  if (['reversed', 'cancelled'].includes(targetStatus) && reason.length < 3) {
    return res.status(400).json({ error: 'يرجى إدخال سبب الإلغاء أو العكس.' });
  }

  const now = new Date().toISOString();
  db.exec('BEGIN IMMEDIATE;');
  try {
    db.prepare(
      `UPDATE disbursement_vouchers SET status = ?, approved_by = ?, approved_by_name = ?, approved_at = ?, cancel_reason = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      targetStatus,
      ['approved', 'paid'].includes(targetStatus) ? req.authUser!.profileId : existing.approved_by,
      ['approved', 'paid'].includes(targetStatus) ? req.authUser!.fullName : existing.approved_by_name,
      ['approved', 'paid'].includes(targetStatus) ? now : existing.approved_at,
      ['reversed', 'cancelled'].includes(targetStatus) ? reason : existing.cancel_reason,
      now,
      existing.id
    );

    if (targetStatus === 'paid') {
      const existsTx = db
        .prepare("SELECT id FROM client_transactions WHERE reference_type = 'disbursement' AND reference_id = ?")
        .get(existing.id);
      if (!existsTx) {
        db.prepare(
          `INSERT INTO client_transactions (id, client_id, contract_id, case_id, transaction_type, reference_type, reference_id, reference_number, transaction_date, description, amount, currency, status, created_by, created_at)
           VALUES (?, ?, ?, ?, 'disbursement_paid', 'disbursement', ?, ?, ?, ?, ?, ?, 'paid', ?, ?)`
        ).run(
          newId(),
          existing.client_id,
          existing.contract_id || null,
          existing.case_id || null,
          existing.id,
          existing.voucher_number,
          existing.disbursement_date,
          `${existing.expense_type} — ${existing.description} (وصل صرف داخلي ${existing.voucher_number})`,
          existing.amount,
          existing.currency,
          req.authUser!.profileId,
          now
        );
      }
    }
    if (targetStatus === 'reversed' || targetStatus === 'cancelled') {
      db.prepare("UPDATE client_transactions SET status = ? WHERE reference_type = 'disbursement' AND reference_id = ?").run(
        targetStatus,
        existing.id
      );
    }
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  recordDocumentAudit({
    entityType: 'disbursement_vouchers',
    entityId: existing.id,
    referenceNumber: existing.voucher_number,
    action: `DISBURSEMENT_${targetStatus.toUpperCase()}`,
    actorProfileId: req.authUser!.profileId,
    actorUsername: req.authUser!.username,
    actorRole: req.authUser!.role,
    details: { reason },
  });

  res.json(db.prepare('SELECT * FROM disbursement_vouchers WHERE id = ?').get(existing.id));
});

// =========================================================================
// Client Financial Statement (Clear separation of Firm Fees vs Gov Expenses)
// =========================================================================
router.get('/clients/:id/statement', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'ACCOUNTANT'), (req, res) => {
  const client = db.prepare('SELECT * FROM clients WHERE id = ? AND deleted_at IS NULL').get(req.params.id) as any;
  if (!client) return res.status(404).json({ error: 'العميل غير موجود.' });
  const currency = req.query.currency === 'USD' ? 'USD' : 'IQD';
  const transactions = db
    .prepare('SELECT * FROM client_transactions WHERE client_id = ? AND currency = ? ORDER BY transaction_date ASC, created_at ASC')
    .all(client.id, currency) as any[];
  const summary = calculateClientFinancialSummary(transactions);

  res.json({
    client,
    currency,
    summary,
    transactions,
    generatedAt: new Date().toISOString(),
  });
});

router.post('/clients/:id/statement/save', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'ACCOUNTANT'), (req, res) => {
  const client = db.prepare('SELECT * FROM clients WHERE id = ? AND deleted_at IS NULL').get(req.params.id) as any;
  if (!client) return res.status(404).json({ error: 'العميل غير موجود.' });
  const currency = req.body?.currency === 'USD' ? 'USD' : 'IQD';
  const transactions = db
    .prepare('SELECT * FROM client_transactions WHERE client_id = ? AND currency = ? ORDER BY transaction_date ASC')
    .all(client.id, currency) as any[];
  const summary = calculateClientFinancialSummary(transactions);
  const statementNumber = nextDocumentNumber('STM');
  const id = newId();
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO client_account_statements (id, statement_number, client_id, period_from, period_to, currency, summary_json, generated_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    statementNumber,
    client.id,
    sanitizeText(req.body?.period_from || '', 20) || null,
    sanitizeText(req.body?.period_to || now.slice(0, 10), 20),
    currency,
    JSON.stringify(summary),
    req.authUser!.profileId,
    now
  );

  recordDocumentAudit({
    entityType: 'client_account_statements',
    entityId: id,
    referenceNumber: statementNumber,
    action: 'STATEMENT_ISSUED',
    actorProfileId: req.authUser!.profileId,
    actorUsername: req.authUser!.username,
    actorRole: req.authUser!.role,
  });

  res.status(201).json({ id, statement_number: statementNumber, currency, summary, created_at: now });
});

// =========================================================================
// Private Attachment Upload (Gov receipts, signed contracts, supporting docs)
// =========================================================================
router.post(
  '/attachments/upload',
  requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'LAWYER', 'ACCOUNTANT'),
  docUpload.single('file'),
  async (req, res) => {
    const file = req.file;
    if (!file) return res.status(400).json({ error: 'يرجى اختيار ملف للرفع.' });
    const entityType = sanitizeText(req.body?.entity_type || 'client', 60);
    const entityId = sanitizeText(req.body?.entity_id || '', 80);
    const attachmentKind = ['supporting', 'gov_receipt', 'signed_copy', 'export_pdf'].includes(req.body?.attachment_kind)
      ? req.body.attachment_kind
      : 'supporting';
    if (!entityId) return res.status(400).json({ error: 'معرّف السجل المرتبط مطلوب.' });

    const ext = path.extname(file.originalname).toLowerCase();
    const storedName = `${Date.now()}-${crypto.randomUUID()}${ext}`;
    const targetPath = path.resolve(PRIVATE_DOC_UPLOAD_DIR, storedName);
    if (!targetPath.startsWith(PRIVATE_DOC_UPLOAD_DIR + path.sep)) {
      return res.status(400).json({ error: 'مسار غير صالح.' });
    }
    fs.writeFileSync(targetPath, file.buffer);

    // Optional mirror to Supabase private Storage bucket
    const supabase = getSupabaseAdmin();
    if (supabase) {
      await supabase.storage
        .from('private-legal-documents')
        .upload(`documents/${storedName}`, file.buffer, { contentType: file.mimetype, upsert: false })
        .catch(() => {});
    }

    const id = newId();
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO document_attachments (id, entity_type, entity_id, attachment_kind, storage_bucket, storage_path, original_name, mime_type, size_bytes, uploaded_by, created_at)
       VALUES (?, ?, ?, ?, 'private-legal-documents', ?, ?, ?, ?, ?, ?)`
    ).run(id, entityType, entityId, attachmentKind, storedName, sanitizeText(file.originalname, 200), file.mimetype, file.size, req.authUser!.profileId, now);

    // If uploaded as gov_receipt on a disbursement voucher, link automatically
    if (entityType === 'disbursement_vouchers' && attachmentKind === 'gov_receipt') {
      db.prepare('UPDATE disbursement_vouchers SET gov_receipt_attachment_id = ? WHERE id = ?').run(id, entityId);
    }

    recordDocumentAudit({
      entityType: 'document_attachments',
      entityId: id,
      action: 'ATTACHMENT_UPLOADED',
      actorProfileId: req.authUser!.profileId,
      actorUsername: req.authUser!.username,
      actorRole: req.authUser!.role,
      details: { targetEntity: entityType, targetId: entityId, kind: attachmentKind, size: file.size },
    });

    const signedUrl = `/api/admin/documents/attachments/download/${id}?token=${encodeURIComponent(signAttachmentToken(id, 1800))}`;
    res.status(201).json({ id, original_name: file.originalname, attachment_kind: attachmentKind, signedUrl });
  }
);

// =========================================================================
// Document Audit Logs
// =========================================================================
router.get('/audit-logs', requireRoles('SUPER_ADMIN', 'DIRECTOR'), (_req, res) => {
  res.json(db.prepare('SELECT * FROM document_audit_logs ORDER BY created_at DESC LIMIT 200').all());
});

export default router;

import { Router } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { db, newId, recordAuditLog } from '../db/database';
import {
  PRIVATE_DOC_UPLOAD_DIR,
  nextDocumentNumber,
  recordDocumentAudit,
} from '../db/documentsDb';
import {
  RECEIPT_VOUCHER_FS_PATH,
  syncReceiptVoucherToSupabaseStorage,
} from '../db/accountingDb';
import { requireAuth, requireRoles, sanitizeText } from '../security/middleware';
import { signAttachmentToken, verifyAttachmentToken } from '../security/crypto';
import { getSupabaseAdmin, isSupabaseConfigured } from '../services/supabaseClient';
import {
  amountToArabicWords,
  amountToEnglishWords,
  type CurrencyCode,
} from '../../src/lib/documents';
import {
  OFFICIAL_RECEIPT_VOUCHER_PATH,
  canApproveOrRejectDisbursement,
  canCreateNonClientDisbursement,
  canMarkDisbursementPaid,
  canReviewDisbursement,
  canReverseOrCancelDisbursement,
  computeAccountingSummary,
  computeNextDueDate,
  evaluateRecurringDueStatus,
  resolveAccountingBucket,
  type RecurrenceInterval,
} from '../../src/lib/accounting';

const router = Router();

const ALLOWED_MIMES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/msword',
]);
const ALLOWED_EXTS = new Set(['.pdf', '.jpg', '.jpeg', '.png', '.webp', '.docx', '.doc']);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_MIMES.has(file.mimetype) || !ALLOWED_EXTS.has(ext)) {
      return cb(new Error('صيغة المرفق غير مدعومة. المسموح: PDF, JPG, PNG, WebP, DOC, DOCX.'));
    }
    cb(null, true);
  },
});

// Signed private attachment download for disbursement_attachments
router.get('/attachments/download/:id', (req, res) => {
  const token = String(req.query.token || '');
  const verifiedId = verifyAttachmentToken(token);
  if (!verifiedId || verifiedId !== req.params.id) {
    return res.status(403).json({ error: 'رابط التنزيل غير صالح أو منتهي الصلاحية.' });
  }
  const att = db.prepare('SELECT * FROM disbursement_attachments WHERE id = ?').get(verifiedId) as any;
  if (!att) return res.status(404).json({ error: 'المرفق غير موجود.' });
  const resolved = path.resolve(PRIVATE_DOC_UPLOAD_DIR, att.storage_path);
  if (!resolved.startsWith(PRIVATE_DOC_UPLOAD_DIR + path.sep) || !fs.existsSync(resolved)) {
    return res.status(404).json({ error: 'تعذر العثور على الملف.' });
  }
  res.setHeader('Content-Type', att.mime_type);
  res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(att.original_name)}"`);
  return res.sendFile(resolved);
});

router.use(requireAuth);

// =========================================================================
// Receipt Voucher Artwork Info & Sync
// =========================================================================
router.get('/receipt-voucher-asset', (_req, res) => {
  const exists = fs.existsSync(RECEIPT_VOUCHER_FS_PATH);
  res.json({
    url: OFFICIAL_RECEIPT_VOUCHER_PATH,
    filePresent: exists,
    supabaseConfigured: isSupabaseConfigured(),
    paperSize: 'A5 Landscape (210 × 148 mm)',
  });
});

router.post('/receipt-voucher-asset/sync', requireRoles('SUPER_ADMIN', 'DIRECTOR'), async (_req, res) => {
  res.json(await syncReceiptVoucherToSupabaseStorage());
});

// =========================================================================
// Expense Categories, Expense Types & Cost Centers (CRUD)
// =========================================================================
router.get('/categories', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'ACCOUNTANT', 'LAWYER'), (_req, res) => {
  res.json(db.prepare('SELECT * FROM expense_categories ORDER BY display_order ASC, name_ar ASC').all());
});

router.post('/categories', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ACCOUNTANT'), (req, res) => {
  const nameAr = sanitizeText(req.body?.name_ar, 120);
  const nameEn = sanitizeText(req.body?.name_en || '', 120);
  const bucket = req.body?.accounting_bucket === 'client_billable' ? 'client_billable' : 'firm_operating';
  const rawCode = sanitizeText(req.body?.code || `cat_${crypto.randomBytes(3).toString('hex')}`, 40)
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_');
  if (nameAr.length < 2) return res.status(400).json({ error: 'اسم التصنيف مطلوب.' });
  const id = newId();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO expense_categories (id, code, name_ar, name_en, accounting_bucket, requires_client_or_case, description_ar, is_active, display_order, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1, 99, ?, ?)`
  ).run(id, rawCode, nameAr, nameEn, bucket, bucket === 'client_billable' ? 1 : 0, sanitizeText(req.body?.description_ar || '', 400), now, now);
  res.status(201).json(db.prepare('SELECT * FROM expense_categories WHERE id = ?').get(id));
});

router.put('/categories/:id', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ACCOUNTANT'), (req, res) => {
  const existing = db.prepare('SELECT * FROM expense_categories WHERE id = ?').get(req.params.id) as any;
  if (!existing) return res.status(404).json({ error: 'التصنيف غير موجود.' });
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE expense_categories SET name_ar = ?, name_en = ?, description_ar = ?, is_active = ?, updated_at = ? WHERE id = ?`
  ).run(
    sanitizeText(req.body?.name_ar ?? existing.name_ar, 120),
    sanitizeText(req.body?.name_en ?? existing.name_en, 120),
    sanitizeText(req.body?.description_ar ?? existing.description_ar ?? '', 400),
    req.body?.is_active !== undefined ? (req.body.is_active ? 1 : 0) : existing.is_active,
    now,
    existing.id
  );
  res.json(db.prepare('SELECT * FROM expense_categories WHERE id = ?').get(existing.id));
});

router.get('/expense-types', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'ACCOUNTANT', 'LAWYER'), (req, res) => {
  const catId = String(req.query.category_id || '');
  const rows = catId
    ? db
        .prepare(
          `SELECT et.*, ec.code AS category_code, ec.name_ar AS category_name_ar
           FROM expense_types et JOIN expense_categories ec ON ec.id = et.category_id
           WHERE et.category_id = ? ORDER BY et.display_order ASC, et.name_ar ASC`
        )
        .all(catId)
    : db
        .prepare(
          `SELECT et.*, ec.code AS category_code, ec.name_ar AS category_name_ar
           FROM expense_types et JOIN expense_categories ec ON ec.id = et.category_id
           ORDER BY ec.display_order ASC, et.display_order ASC, et.name_ar ASC`
        )
        .all();
  res.json(rows);
});

router.post('/expense-types', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ACCOUNTANT'), (req, res) => {
  const categoryId = String(req.body?.category_id || '');
  const nameAr = sanitizeText(req.body?.name_ar, 160);
  if (!categoryId || nameAr.length < 2) {
    return res.status(400).json({ error: 'التصنيف الرئيسي واسم نوع المصروف مطلوبان.' });
  }
  const id = newId();
  const code = `type_${crypto.randomBytes(3).toString('hex')}`;
  const nature = req.body?.default_nature === 'fixed' ? 'fixed' : 'variable';
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO expense_types (id, category_id, code, name_ar, name_en, default_nature, is_active, display_order, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 1, 99, ?, ?)`
  ).run(id, categoryId, code, nameAr, sanitizeText(req.body?.name_en || '', 160), nature, now, now);
  res.status(201).json(db.prepare('SELECT * FROM expense_types WHERE id = ?').get(id));
});

router.put('/expense-types/:id', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ACCOUNTANT'), (req, res) => {
  const existing = db.prepare('SELECT * FROM expense_types WHERE id = ?').get(req.params.id) as any;
  if (!existing) return res.status(404).json({ error: 'نوع المصروف غير موجود.' });
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE expense_types SET name_ar = ?, name_en = ?, default_nature = ?, is_active = ?, updated_at = ? WHERE id = ?`
  ).run(
    sanitizeText(req.body?.name_ar ?? existing.name_ar, 160),
    sanitizeText(req.body?.name_en ?? existing.name_en, 160),
    req.body?.default_nature === 'fixed' ? 'fixed' : req.body?.default_nature === 'variable' ? 'variable' : existing.default_nature,
    req.body?.is_active !== undefined ? (req.body.is_active ? 1 : 0) : existing.is_active,
    now,
    existing.id
  );
  res.json(db.prepare('SELECT * FROM expense_types WHERE id = ?').get(existing.id));
});

router.get('/cost-centers', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'ACCOUNTANT', 'LAWYER'), (_req, res) => {
  res.json(db.prepare('SELECT * FROM expense_centers ORDER BY display_order ASC, name_ar ASC').all());
});

router.post('/cost-centers', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ACCOUNTANT'), (req, res) => {
  const nameAr = sanitizeText(req.body?.name_ar, 160);
  if (nameAr.length < 2) return res.status(400).json({ error: 'اسم مركز التكلفة مطلوب.' });
  const id = newId();
  const code = sanitizeText(req.body?.code || `CC_${crypto.randomBytes(2).toString('hex')}`, 32).toUpperCase().replace(/[^A-Z0-9_]/g, '_');
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO expense_centers (id, code, name_ar, name_en, description, is_active, display_order, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 1, 99, ?, ?)`
  ).run(id, code, nameAr, sanitizeText(req.body?.name_en || '', 160), sanitizeText(req.body?.description || '', 400), now, now);
  res.status(201).json(db.prepare('SELECT * FROM expense_centers WHERE id = ?').get(id));
});

router.put('/cost-centers/:id', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ACCOUNTANT'), (req, res) => {
  const existing = db.prepare('SELECT * FROM expense_centers WHERE id = ?').get(req.params.id) as any;
  if (!existing) return res.status(404).json({ error: 'مركز التكلفة غير موجود.' });
  db.prepare(
    `UPDATE expense_centers SET name_ar = ?, name_en = ?, description = ?, is_active = ?, updated_at = ? WHERE id = ?`
  ).run(
    sanitizeText(req.body?.name_ar ?? existing.name_ar, 160),
    sanitizeText(req.body?.name_en ?? existing.name_en, 160),
    sanitizeText(req.body?.description ?? existing.description ?? '', 400),
    req.body?.is_active !== undefined ? (req.body.is_active ? 1 : 0) : existing.is_active,
    new Date().toISOString(),
    existing.id
  );
  res.json(db.prepare('SELECT * FROM expense_centers WHERE id = ?').get(existing.id));
});

router.get('/cases-list', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'ACCOUNTANT', 'LAWYER'), (_req, res) => {
  res.json(
    db
      .prepare('SELECT id, title, title_en, category, category_en FROM legal_cases WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 200')
      .all()
  );
});

// =========================================================================
// Advanced Disbursement Vouchers (Office / Company / Client / Case)
// Client, Case & Contract are STRICTLY OPTIONAL for Office/Company expenses!
// =========================================================================
router.get('/disbursements', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'ACCOUNTANT', 'LAWYER'), (req, res) => {
  const where: string[] = ['1 = 1'];
  const params: any[] = [];

  // LAWYER strictly scoped to their own disbursement requests
  if (req.authUser!.role === 'LAWYER') {
    where.push('d.created_by = ?');
    params.push(req.authUser!.profileId);
  }
  if (req.query.category && req.query.category !== 'all') {
    where.push('ec.code = ?');
    params.push(String(req.query.category));
  }
  if (req.query.nature && req.query.nature !== 'all') {
    where.push('d.expense_nature = ?');
    params.push(String(req.query.nature));
  }
  if (req.query.status && req.query.status !== 'all') {
    where.push('d.status = ?');
    params.push(String(req.query.status));
  }
  if (req.query.currency && req.query.currency !== 'all') {
    where.push('d.currency = ?');
    params.push(String(req.query.currency));
  }
  if (req.query.from) {
    where.push('d.disbursement_date >= ?');
    params.push(String(req.query.from));
  }
  if (req.query.to) {
    where.push('d.disbursement_date <= ?');
    params.push(String(req.query.to));
  }
  if (req.query.q) {
    const like = `%${sanitizeText(String(req.query.q), 100)}%`;
    where.push('(d.voucher_number LIKE ? OR d.beneficiary_name LIKE ? OR d.description LIKE ? OR d.invoice_number LIKE ? OR c.full_name LIKE ?)');
    params.push(like, like, like, like, like);
  }

  const rows = db
    .prepare(
      `SELECT d.*,
              c.full_name AS client_name,
              c.phone AS client_phone,
              ct.contract_number,
              lc.title AS case_title,
              ec.code AS expense_category_code,
              ec.name_ar AS expense_category_name,
              ec.name_en AS expense_category_name_en,
              cc.name_ar AS cost_center_name,
              cc.name_en AS cost_center_name_en
       FROM disbursement_vouchers d
       LEFT JOIN clients c ON c.id = d.client_id
       LEFT JOIN client_contracts ct ON ct.id = d.contract_id
       LEFT JOIN legal_cases lc ON lc.id = d.case_id
       LEFT JOIN expense_categories ec ON ec.id = d.expense_category_id
       LEFT JOIN expense_centers cc ON cc.id = d.cost_center_id
       WHERE ${where.join(' AND ')}
       ORDER BY d.created_at DESC LIMIT 300`
    )
    .all(...params)
    .map((d: any) => {
      const atts = db
        .prepare('SELECT * FROM disbursement_attachments WHERE disbursement_id = ? ORDER BY created_at DESC')
        .all(d.id)
        .map((a: any) => ({
          ...a,
          signedUrl: `/api/admin/accounting/attachments/download/${a.id}?token=${encodeURIComponent(signAttachmentToken(a.id, 1800))}`,
        }));
      const legacyGov = d.gov_receipt_attachment_id
        ? {
            id: d.gov_receipt_attachment_id,
            signedUrl: `/api/admin/documents/attachments/download/${d.gov_receipt_attachment_id}?token=${encodeURIComponent(signAttachmentToken(d.gov_receipt_attachment_id, 1800))}`,
          }
        : null;
      const approvals = db
        .prepare('SELECT * FROM expense_approvals WHERE disbursement_id = ? ORDER BY created_at DESC')
        .all(d.id);
      return {
        ...d,
        attachments: atts,
        govAttachment: atts.find((x: any) => x.attachment_kind === 'gov_receipt') || legacyGov,
        approvals,
      };
    });

  res.json(rows);
});

router.post('/disbursements', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'ACCOUNTANT', 'LAWYER'), (req, res) => {
  const b = req.body || {};

  // Duplicate submission guard (idempotency_key)
  const idempotencyKey = sanitizeText(b.idempotency_key || '', 120) || null;
  if (idempotencyKey) {
    const dup = db.prepare('SELECT id, voucher_number FROM disbursement_vouchers WHERE idempotency_key = ?').get(idempotencyKey) as any;
    if (dup) {
      return res.status(409).json({
        error: `تم تسجيل هذا الطلب مسبقاً برقم السند ${dup.voucher_number}.`,
        voucher_number: dup.voucher_number,
        id: dup.id,
      });
    }
  }

  // Resolve category (defaults to 'office' when omitted)
  let catRow: any = null;
  if (b.expense_category_id) {
    catRow = db.prepare('SELECT * FROM expense_categories WHERE id = ?').get(String(b.expense_category_id));
  } else if (b.expense_category_code) {
    catRow = db.prepare('SELECT * FROM expense_categories WHERE code = ?').get(String(b.expense_category_code));
  }
  if (!catRow) {
    catRow = db.prepare("SELECT * FROM expense_categories WHERE code = 'office'").get();
  }
  const catCode = String(catRow?.code || 'office');

  // Strict role rule: LAWYER may ONLY request client/case disbursements (never firm office/company!)
  if (req.authUser!.role === 'LAWYER' && !['client', 'case'].includes(catCode)) {
    return res.status(403).json({
      error: 'يمكن للمحامي إنشاء طلبات صرف مرتبطة بالعملاء أو القضايا فقط. مصروفات المكتب والشركة محصورة بالمحاسب والإدارة.',
    });
  }
  if (!['client', 'case'].includes(catCode) && !canCreateNonClientDisbursement(req.authUser!.role)) {
    return res.status(403).json({ error: 'لا تملك صلاحية إنشاء سند صرف لمصروفات المكتب أو الشركة.' });
  }

  const clientId = b.client_id ? String(b.client_id).trim() || null : null;
  const caseId = b.case_id ? String(b.case_id).trim() || null : null;
  const contractId = b.contract_id ? String(b.contract_id).trim() || null : null;

  // Validate optional FK existence only if supplied
  if (clientId && !db.prepare('SELECT id FROM clients WHERE id = ? AND deleted_at IS NULL').get(clientId)) {
    return res.status(400).json({ error: 'العميل المحدد غير موجود.' });
  }
  if (caseId && !db.prepare('SELECT id FROM legal_cases WHERE id = ? AND deleted_at IS NULL').get(caseId)) {
    return res.status(400).json({ error: 'القضية المحددة غير موجودة.' });
  }

  const amount = Number(b.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ error: 'يرجى إدخال مبلغ صحيح أكبر من صفر.' });
  }
  const currency: CurrencyCode = b.currency === 'USD' ? 'USD' : 'IQD';
  const nature = b.expense_nature === 'fixed' ? 'fixed' : 'variable';
  const beneficiaryName = sanitizeText(b.beneficiary_name || '', 180);
  if (beneficiaryName.length < 2) {
    return res.status(400).json({ error: 'اسم المستفيد مطلوب.' });
  }
  const description = sanitizeText(b.description || '', 1200);
  if (description.length < 2) {
    return res.status(400).json({ error: 'وصف المصروف مطلوب.' });
  }

  let expenseTypeLabel = sanitizeText(b.expense_type || '', 160);
  let expenseTypeId = b.expense_type_id ? String(b.expense_type_id) : null;
  if (expenseTypeId) {
    const et = db.prepare('SELECT id, name_ar FROM expense_types WHERE id = ?').get(expenseTypeId) as any;
    if (et && !expenseTypeLabel) expenseTypeLabel = et.name_ar;
    if (!et) expenseTypeId = null;
  }
  if (!expenseTypeLabel) expenseTypeLabel = catRow?.name_ar || 'مصروف عام';

  const paymentMethod = ['cash', 'bank_transfer', 'cheque', 'electronic', 'other'].includes(b.payment_method)
    ? b.payment_method
    : 'cash';
  const initialStatus = b.submit_for_approval === true ? 'pending_approval' : 'draft';
  const disbursementDate = sanitizeText(b.disbursement_date || new Date().toISOString().slice(0, 10), 20);
  const now = new Date().toISOString();
  const id = newId();
  const voucherNumber = nextDocumentNumber('DIS');

  db.exec('BEGIN IMMEDIATE;');
  try {
    db.prepare(
      `INSERT INTO disbursement_vouchers (
        id, voucher_number, disbursement_date, client_id, contract_id, case_id,
        expense_category_id, expense_type_id, cost_center_id, expense_nature,
        beneficiary_entity, beneficiary_name, beneficiary_phone, government_entity,
        expense_type, description, amount, currency, amount_words_ar, amount_words_en,
        payment_method, payment_account, invoice_number, executed_by_name, approved_by_name,
        internal_notes, visible_to_client, is_internal_voucher_notice, recurring_expense_id,
        idempotency_key, language, status, use_letterhead, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      voucherNumber,
      disbursementDate,
      clientId,
      contractId,
      caseId,
      catRow?.id || null,
      expenseTypeId,
      b.cost_center_id || null,
      nature,
      sanitizeText(b.beneficiary_entity || '', 180) || null,
      beneficiaryName,
      sanitizeText(b.beneficiary_phone || '', 40) || null,
      sanitizeText(b.government_entity || b.beneficiary_entity || '', 180) || null,
      expenseTypeLabel,
      description,
      amount,
      currency,
      amountToArabicWords(amount, currency),
      amountToEnglishWords(amount, currency),
      paymentMethod,
      sanitizeText(b.payment_account || '', 160) || null,
      sanitizeText(b.invoice_number || '', 100) || null,
      sanitizeText(b.executed_by_name || req.authUser!.fullName, 160),
      sanitizeText(b.internal_notes || '', 1200) || null,
      ['client', 'case'].includes(catCode) && b.visible_to_client !== false ? 1 : 0,
      b.recurring_expense_id || null,
      idempotencyKey,
      b.language === 'en' ? 'en' : 'ar',
      initialStatus,
      b.use_letterhead === false ? 0 : 1,
      req.authUser!.profileId,
      now,
      now
    );

    db.prepare(
      `INSERT INTO expense_approvals (id, disbursement_id, from_status, to_status, decision, comment, actor_profile_id, actor_username, actor_role, created_at)
       VALUES (?, ?, NULL, ?, 'submit', ?, ?, ?, ?, ?)`
    ).run(
      newId(),
      id,
      initialStatus,
      initialStatus === 'pending_approval' ? 'Submitted for director approval' : 'Created draft',
      req.authUser!.profileId,
      req.authUser!.username,
      req.authUser!.role,
      now
    );
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  recordDocumentAudit({
    entityType: 'disbursement_vouchers',
    entityId: id,
    referenceNumber: voucherNumber,
    action: initialStatus === 'pending_approval' ? 'DISBURSEMENT_SUBMITTED' : 'DISBURSEMENT_DRAFT_CREATED',
    actorProfileId: req.authUser!.profileId,
    actorUsername: req.authUser!.username,
    actorRole: req.authUser!.role,
    details: { category: catCode, nature, amount, currency, hasClient: Boolean(clientId), hasCase: Boolean(caseId) },
  });

  const created = db
    .prepare(
      `SELECT d.*, ec.code AS expense_category_code, ec.name_ar AS expense_category_name, cc.name_ar AS cost_center_name,
              c.full_name AS client_name, lc.title AS case_title
       FROM disbursement_vouchers d
       LEFT JOIN expense_categories ec ON ec.id = d.expense_category_id
       LEFT JOIN expense_centers cc ON cc.id = d.cost_center_id
       LEFT JOIN clients c ON c.id = d.client_id
       LEFT JOIN legal_cases lc ON lc.id = d.case_id
       WHERE d.id = ?`
    )
    .get(id);

  res.status(201).json(created);
});

router.post('/disbursements/:id/workflow', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'ACCOUNTANT'), (req, res) => {
  const existing = db
    .prepare(
      `SELECT d.*, ec.code AS category_code, ec.accounting_bucket
       FROM disbursement_vouchers d
       LEFT JOIN expense_categories ec ON ec.id = d.expense_category_id
       WHERE d.id = ?`
    )
    .get(req.params.id) as any;

  if (!existing) return res.status(404).json({ error: 'سند الصرف غير موجود.' });

  const targetStatus = String(req.body?.targetStatus || '');
  const reason = sanitizeText(req.body?.reason || '', 500);
  const role = req.authUser!.role;

  const allowedTargets = ['pending_approval', 'reviewed', 'approved', 'paid', 'rejected', 'cancelled', 'reversed'];
  if (!allowedTargets.includes(targetStatus)) {
    return res.status(400).json({ error: 'الحالة المطلوبة غير صالحة.' });
  }

  // Strict server-side RBAC per transition
  if (targetStatus === 'reviewed' && !canReviewDisbursement(role)) {
    return res.status(403).json({ error: 'المراجعة تتطلب صلاحية المحاسب أو المدير.' });
  }
  if (['approved', 'rejected'].includes(targetStatus) && !canApproveOrRejectDisbursement(role)) {
    return res.status(403).json({ error: 'اعتماد أو رفض سند الصرف يتطلب صلاحية المدير العام أو السوبر أدمن.' });
  }
  if (targetStatus === 'paid' && !canMarkDisbursementPaid(role)) {
    return res.status(403).json({ error: 'تسجيل الدفع الفعلي يتطلب صلاحية المحاسب أو المدير.' });
  }
  if (['cancelled', 'reversed'].includes(targetStatus) && !canReverseOrCancelDisbursement(role)) {
    return res.status(403).json({ error: 'إلغاء أو عكس سند الصرف يتطلب صلاحية المدير العام أو السوبر أدمن.' });
  }

  // Strict state machine guards (mandatory accounting rules!)
  if (targetStatus === 'paid' && existing.status !== 'approved') {
    return res.status(409).json({
      error: 'لا يمكن تسجيل الدفع وترحيل المصروف قبل اعتماد سند الصرف من المدير أولاً.',
    });
  }
  if (['rejected', 'cancelled', 'reversed'].includes(targetStatus) && reason.length < 3) {
    return res.status(400).json({ error: 'يجب ذكر سبب واضح وموثق عند الرفض أو الإلغاء أو العكس.' });
  }
  if (existing.status === 'rejected' && targetStatus === 'paid') {
    return res.status(409).json({ error: 'لا يمكن دفع طلب صرف مرفوض.' });
  }
  if (['cancelled', 'reversed'].includes(existing.status)) {
    return res.status(409).json({ error: 'هذا السند ملغي أو معكوس مسبقاً.' });
  }

  const now = new Date().toISOString();
  const catCode = existing.category_code || (existing.client_id ? 'client' : 'office');
  const bucket = resolveAccountingBucket(catCode);
  let reversalVoucherId: string | null = null;
  let reversalVoucherNumber: string | null = null;

  db.exec('BEGIN IMMEDIATE;');
  try {
    db.prepare(
      `UPDATE disbursement_vouchers SET
         status = ?,
         approved_by = ?,
         approved_by_name = ?,
         approved_at = ?,
         paid_by = ?,
         paid_at = ?,
         rejected_reason = ?,
         cancel_reason = ?,
         updated_at = ?
       WHERE id = ?`
    ).run(
      targetStatus,
      ['approved', 'paid'].includes(targetStatus) ? req.authUser!.profileId : existing.approved_by,
      targetStatus === 'approved' ? req.authUser!.fullName : existing.approved_by_name,
      targetStatus === 'approved' ? now : existing.approved_at,
      targetStatus === 'paid' ? req.authUser!.profileId : existing.paid_by,
      targetStatus === 'paid' ? now : existing.paid_at,
      targetStatus === 'rejected' ? reason : existing.rejected_reason,
      ['cancelled', 'reversed'].includes(targetStatus) ? reason : existing.cancel_reason,
      now,
      existing.id
    );

    // Post to immutable expense_transactions ONLY when transitioning to PAID (preventing double posting!)
    if (targetStatus === 'paid') {
      const existsExpTx = db
        .prepare("SELECT id FROM expense_transactions WHERE disbursement_id = ? AND entry_type = 'disbursement_paid'")
        .get(existing.id);
      if (!existsExpTx) {
        db.prepare(
          `INSERT INTO expense_transactions (
             id, disbursement_id, voucher_number, accounting_bucket, category_code, expense_nature,
             cost_center_id, client_id, case_id, entry_type, transaction_date, amount, currency,
             description, posted_by, created_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'disbursement_paid', ?, ?, ?, ?, ?, ?)`
        ).run(
          newId(),
          existing.id,
          existing.voucher_number,
          bucket,
          catCode,
          existing.expense_nature || 'variable',
          existing.cost_center_id || null,
          existing.client_id || null,
          existing.case_id || null,
          existing.disbursement_date,
          existing.amount,
          existing.currency,
          `${existing.expense_type} — ${existing.description} (${existing.voucher_number})`,
          req.authUser!.profileId,
          now
        );
      }

      // If strictly linked to a client AND classified as client_billable, mirror into client_transactions (NEVER firm operating!)
      if (existing.client_id && bucket === 'client_billable') {
        const existsCliTx = db
          .prepare("SELECT id FROM client_transactions WHERE reference_type = 'disbursement' AND reference_id = ?")
          .get(existing.id);
        if (!existsCliTx) {
          db.prepare(
            `INSERT INTO client_transactions (
               id, client_id, contract_id, case_id, transaction_type, reference_type, reference_id,
               reference_number, transaction_date, description, amount, currency, status, created_by, created_at
             ) VALUES (?, ?, ?, ?, 'disbursement_paid', 'disbursement', ?, ?, ?, ?, ?, ?, 'paid', ?, ?)`
          ).run(
            newId(),
            existing.client_id,
            existing.contract_id || null,
            existing.case_id || null,
            existing.id,
            existing.voucher_number,
            existing.disbursement_date,
            `${existing.expense_type} — ${existing.description} (سند صرف داخلي ${existing.voucher_number})`,
            existing.amount,
            existing.currency,
            req.authUser!.profileId,
            now
          );
        }
      }
    }

    // Reversal / Cancellation of a PAID voucher posts a documented immutable reversal entry (NO deletion!)
    if ((targetStatus === 'reversed' || targetStatus === 'cancelled') && existing.status === 'paid') {
      db.prepare(
        `INSERT INTO expense_transactions (
           id, disbursement_id, voucher_number, accounting_bucket, category_code, expense_nature,
           cost_center_id, client_id, case_id, entry_type, transaction_date, amount, currency,
           description, posted_by, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'reversal', ?, ?, ?, ?, ?, ?)`
      ).run(
        newId(),
        existing.id,
        existing.voucher_number,
        bucket,
        catCode,
        existing.expense_nature || 'variable',
        existing.cost_center_id || null,
        existing.client_id || null,
        existing.case_id || null,
        now.slice(0, 10),
        existing.amount,
        existing.currency,
        `قيد عكسي لإلغاء/عكس السند ${existing.voucher_number}: ${reason}`,
        req.authUser!.profileId,
        now
      );

      if (existing.client_id) {
        db.prepare("UPDATE client_transactions SET status = ? WHERE reference_type = 'disbursement' AND reference_id = ?").run(
          targetStatus,
          existing.id
        );
      }

      if (targetStatus === 'reversed') {
        reversalVoucherId = newId();
        reversalVoucherNumber = `${existing.voucher_number}-REV`;
      }
    } else if ((targetStatus === 'reversed' || targetStatus === 'cancelled') && existing.client_id) {
      db.prepare("UPDATE client_transactions SET status = ? WHERE reference_type = 'disbursement' AND reference_id = ?").run(
        targetStatus,
        existing.id
      );
    }

    const decisionMap: Record<string, string> = {
      pending_approval: 'submit',
      reviewed: 'review',
      approved: 'approve',
      paid: 'pay',
      rejected: 'reject',
      cancelled: 'cancel',
      reversed: 'reverse',
    };

    db.prepare(
      `INSERT INTO expense_approvals (id, disbursement_id, from_status, to_status, decision, comment, actor_profile_id, actor_username, actor_role, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      newId(),
      existing.id,
      existing.status,
      targetStatus,
      decisionMap[targetStatus] || 'review',
      reason || null,
      req.authUser!.profileId,
      req.authUser!.username,
      req.authUser!.role,
      now
    );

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
    details: { fromStatus: existing.status, toStatus: targetStatus, reason, reversalVoucherNumber, bucket },
  });
  recordAuditLog({
    actorProfileId: req.authUser!.profileId,
    actorUsername: req.authUser!.username,
    actorRole: req.authUser!.role,
    action: `DISBURSEMENT_${targetStatus.toUpperCase()}`,
    entityType: 'disbursement_vouchers',
    entityId: existing.id,
    ipAddress: req.ip,
    outcome: 'success',
    details: { voucherNumber: existing.voucher_number, reason },
  });

  const updated = db
    .prepare(
      `SELECT d.*, ec.code AS expense_category_code, ec.name_ar AS expense_category_name, cc.name_ar AS cost_center_name,
              c.full_name AS client_name, lc.title AS case_title
       FROM disbursement_vouchers d
       LEFT JOIN expense_categories ec ON ec.id = d.expense_category_id
       LEFT JOIN expense_centers cc ON cc.id = d.cost_center_id
       LEFT JOIN clients c ON c.id = d.client_id
       LEFT JOIN legal_cases lc ON lc.id = d.case_id
       WHERE d.id = ?`
    )
    .get(existing.id);

  res.json({ ...(updated as any), reversalVoucherId, reversalVoucherNumber });
});

// Explicitly block silent deletion of financial vouchers!
router.delete('/disbursements/:id', (_req, res) => {
  res.status(403).json({
    error: 'يُمنع حذف سندات الصرف المالية المعتمدة أو المسجلة. يرجى استخدام إجراء الإلغاء أو القيد العكسي الموثق.',
  });
});

// Dedicated Disbursement Attachments Upload
router.post(
  '/disbursements/:id/attachments',
  requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'ACCOUNTANT', 'LAWYER'),
  upload.single('file'),
  async (req, res) => {
    const file = req.file;
    if (!file) return res.status(400).json({ error: 'يرجى اختيار ملف مرفق.' });
    const disb = db.prepare('SELECT id, voucher_number FROM disbursement_vouchers WHERE id = ?').get(req.params.id) as any;
    if (!disb) return res.status(404).json({ error: 'سند الصرف غير موجود.' });

    const kind = ['gov_receipt', 'invoice', 'supporting', 'signed_voucher'].includes(req.body?.attachment_kind)
      ? req.body.attachment_kind
      : 'supporting';
    const ext = path.extname(file.originalname).toLowerCase();
    const storedName = `disb-${Date.now()}-${crypto.randomUUID()}${ext}`;
    const targetPath = path.resolve(PRIVATE_DOC_UPLOAD_DIR, storedName);
    if (!targetPath.startsWith(PRIVATE_DOC_UPLOAD_DIR + path.sep)) {
      return res.status(400).json({ error: 'مسار غير صالح.' });
    }
    fs.writeFileSync(targetPath, file.buffer);

    const supabase = getSupabaseAdmin();
    if (supabase) {
      await supabase.storage
        .from('private-legal-documents')
        .upload(`disbursements/${storedName}`, file.buffer, { contentType: file.mimetype, upsert: false })
        .catch(() => {});
    }

    const id = newId();
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO disbursement_attachments (id, disbursement_id, attachment_kind, storage_bucket, storage_path, original_name, mime_type, size_bytes, uploaded_by, created_at)
       VALUES (?, ?, ?, 'private-legal-documents', ?, ?, ?, ?, ?, ?)`
    ).run(id, disb.id, kind, storedName, sanitizeText(file.originalname, 200), file.mimetype, file.size, req.authUser!.profileId, now);

    if (kind === 'gov_receipt') {
      db.prepare('UPDATE disbursement_vouchers SET gov_receipt_attachment_id = ? WHERE id = ?').run(id, disb.id);
    }

    const signedUrl = `/api/admin/accounting/attachments/download/${id}?token=${encodeURIComponent(signAttachmentToken(id, 1800))}`;
    res.status(201).json({ id, original_name: file.originalname, attachment_kind: kind, signedUrl });
  }
);

// =========================================================================
// Recurring Expenses (Alert & Pending Request ONLY — Never Auto-Posts!)
// =========================================================================
router.get('/recurring', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ACCOUNTANT'), (_req, res) => {
  const today = new Date().toISOString().slice(0, 10);
  const rows = db
    .prepare(
      `SELECT r.*, ec.code AS category_code, ec.name_ar AS category_name, ec.name_en AS category_name_en,
              cc.name_ar AS cost_center_name, et.name_ar AS expense_type_name
       FROM recurring_expenses r
       LEFT JOIN expense_categories ec ON ec.id = r.category_id
       LEFT JOIN expense_centers cc ON cc.id = r.cost_center_id
       LEFT JOIN expense_types et ON et.id = r.expense_type_id
       ORDER BY r.next_due_date ASC`
    )
    .all()
    .map((r: any) => ({
      ...r,
      dueStatus: evaluateRecurringDueStatus(r.next_due_date, r.alert_days_before, today),
    }));
  res.json(rows);
});

router.post('/recurring', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ACCOUNTANT'), (req, res) => {
  const b = req.body || {};
  const expenseName = sanitizeText(b.expense_name || '', 180);
  const beneficiaryName = sanitizeText(b.beneficiary_name || '', 180);
  const amount = Number(b.expected_amount);
  if (expenseName.length < 2 || beneficiaryName.length < 2 || !Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ error: 'اسم المصروف والمستفيد والمبلغ المتوقع حقول مطلوبة.' });
  }
  const interval = ['monthly', 'quarterly', 'yearly', 'custom_days'].includes(b.interval_type)
    ? b.interval_type
    : 'monthly';
  const now = new Date().toISOString();
  const id = newId();
  const nextDue = sanitizeText(b.next_due_date || now.slice(0, 10), 20);
  let catId = b.category_id || null;
  if (!catId) {
    const defCat = db.prepare("SELECT id FROM expense_categories WHERE code = 'office'").get() as any;
    catId = defCat?.id;
  }

  db.prepare(
    `INSERT INTO recurring_expenses (
      id, expense_name, category_id, expense_type_id, cost_center_id, expense_nature,
      expected_amount, currency, beneficiary_name, financial_account, interval_type,
      custom_interval_days, next_due_date, alert_days_before, assigned_to_profile_id,
      notes, is_active, created_by, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`
  ).run(
    id,
    expenseName,
    catId,
    b.expense_type_id || null,
    b.cost_center_id || null,
    b.expense_nature === 'variable' ? 'variable' : 'fixed',
    amount,
    b.currency === 'USD' ? 'USD' : 'IQD',
    beneficiaryName,
    sanitizeText(b.financial_account || '', 140) || null,
    interval,
    interval === 'custom_days' ? Math.max(1, Number(b.custom_interval_days) || 30) : null,
    nextDue,
    Math.max(0, Number(b.alert_days_before) || 7),
    b.assigned_to_profile_id || null,
    sanitizeText(b.notes || '', 600) || null,
    req.authUser!.profileId,
    now,
    now
  );

  res.status(201).json(db.prepare('SELECT * FROM recurring_expenses WHERE id = ?').get(id));
});

router.put('/recurring/:id', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ACCOUNTANT'), (req, res) => {
  const existing = db.prepare('SELECT * FROM recurring_expenses WHERE id = ?').get(req.params.id) as any;
  if (!existing) return res.status(404).json({ error: 'المصروف الدوري غير موجود.' });
  const b = req.body || {};
  db.prepare(
    `UPDATE recurring_expenses SET
       expense_name = ?, expected_amount = ?, next_due_date = ?, alert_days_before = ?,
       financial_account = ?, notes = ?, is_active = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    sanitizeText(b.expense_name ?? existing.expense_name, 180),
    Number(b.expected_amount) > 0 ? Number(b.expected_amount) : existing.expected_amount,
    sanitizeText(b.next_due_date ?? existing.next_due_date, 20),
    b.alert_days_before !== undefined ? Math.max(0, Number(b.alert_days_before)) : existing.alert_days_before,
    sanitizeText(b.financial_account ?? existing.financial_account ?? '', 140) || null,
    sanitizeText(b.notes ?? existing.notes ?? '', 600) || null,
    b.is_active !== undefined ? (b.is_active ? 1 : 0) : existing.is_active,
    new Date().toISOString(),
    existing.id
  );
  res.json(db.prepare('SELECT * FROM recurring_expenses WHERE id = ?').get(existing.id));
});

/**
 * Generates a PENDING APPROVAL disbursement request from a recurring expense
 * and advances its next_due_date. NEVER marks it paid automatically!
 */
router.post('/recurring/:id/create-request', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ACCOUNTANT'), (req, res) => {
  const rec = db
    .prepare(
      `SELECT r.*, et.name_ar AS type_name_ar, ec.name_ar AS cat_name_ar
       FROM recurring_expenses r
       LEFT JOIN expense_types et ON et.id = r.expense_type_id
       LEFT JOIN expense_categories ec ON ec.id = r.category_id
       WHERE r.id = ? AND r.is_active = 1`
    )
    .get(req.params.id) as any;

  if (!rec) return res.status(404).json({ error: 'المصروف الدوري غير موجود أو غير مفعل.' });

  const now = new Date().toISOString();
  const id = newId();
  const voucherNumber = nextDocumentNumber('DIS');
  const nextDate = computeNextDueDate(
    rec.next_due_date,
    rec.interval_type as RecurrenceInterval,
    rec.custom_interval_days || 30
  );

  db.exec('BEGIN IMMEDIATE;');
  try {
    db.prepare(
      `INSERT INTO disbursement_vouchers (
        id, voucher_number, disbursement_date, client_id, contract_id, case_id,
        expense_category_id, expense_type_id, cost_center_id, expense_nature,
        beneficiary_name, expense_type, description, amount, currency,
        amount_words_ar, amount_words_en, payment_method, payment_account,
        executed_by_name, internal_notes, visible_to_client, is_internal_voucher_notice,
        recurring_expense_id, language, status, use_letterhead, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, NULL, NULL, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'bank_transfer', ?, ?, ?, 0, 1, ?, 'ar', 'pending_approval', 1, ?, ?, ?)`
    ).run(
      id,
      voucherNumber,
      rec.next_due_date,
      rec.category_id,
      rec.expense_type_id || null,
      rec.cost_center_id || null,
      rec.expense_nature,
      rec.beneficiary_name,
      rec.type_name_ar || rec.cat_name_ar || 'مصروف دوري',
      `طلب صرف دوري — ${rec.expense_name} (استحقاق ${rec.next_due_date})`,
      rec.expected_amount,
      rec.currency,
      amountToArabicWords(rec.expected_amount, rec.currency),
      amountToEnglishWords(rec.expected_amount, rec.currency),
      rec.financial_account || null,
      req.authUser!.fullName,
      'تم الإنشاء من جدول المصروفات الدورية وينتظر المراجعة والاعتماد والتسجيل الفعلي للدفع.',
      rec.id,
      req.authUser!.profileId,
      now,
      now
    );

    db.prepare(
      `INSERT INTO expense_approvals (id, disbursement_id, from_status, to_status, decision, comment, actor_profile_id, actor_username, actor_role, created_at)
       VALUES (?, ?, NULL, 'pending_approval', 'submit', ?, ?, ?, ?, ?)`
    ).run(newId(), id, `Generated from recurring expense: ${rec.expense_name}`, req.authUser!.profileId, req.authUser!.username, req.authUser!.role, now);

    db.prepare('UPDATE recurring_expenses SET next_due_date = ?, updated_at = ? WHERE id = ?').run(nextDate, now, rec.id);
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  recordDocumentAudit({
    entityType: 'recurring_expenses',
    entityId: rec.id,
    referenceNumber: voucherNumber,
    action: 'RECURRING_REQUEST_CREATED',
    actorProfileId: req.authUser!.profileId,
    actorUsername: req.authUser!.username,
    actorRole: req.authUser!.role,
    details: { voucherNumber, dueDate: rec.next_due_date, nextDueDate: nextDate },
  });

  res.status(201).json({
    voucher: db.prepare('SELECT * FROM disbursement_vouchers WHERE id = ?').get(id),
    nextDueDate: nextDate,
  });
});

// =========================================================================
// Accounting Dashboard Summary & 12 Financial Reports
// =========================================================================
router.get('/reports/summary', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ACCOUNTANT'), (req, res) => {
  const currency: CurrencyCode = req.query.currency === 'USD' ? 'USD' : 'IQD';
  const from = String(req.query.from || '');
  const to = String(req.query.to || '');

  const where: string[] = ['1 = 1'];
  const params: any[] = [];
  if (from) {
    where.push('d.disbursement_date >= ?');
    params.push(from);
  }
  if (to) {
    where.push('d.disbursement_date <= ?');
    params.push(to);
  }

  const vouchers = db
    .prepare(
      `SELECT d.id, d.voucher_number, d.disbursement_date, d.expense_nature, d.expense_type,
              d.beneficiary_name, d.amount, d.currency, d.status, d.client_id, d.case_id,
              ec.code AS expense_category_code, ec.name_ar AS expense_category_name,
              cc.name_ar AS cost_center_name, c.full_name AS client_name, lc.title AS case_title
       FROM disbursement_vouchers d
       LEFT JOIN expense_categories ec ON ec.id = d.expense_category_id
       LEFT JOIN expense_centers cc ON cc.id = d.cost_center_id
       LEFT JOIN clients c ON c.id = d.client_id
       LEFT JOIN legal_cases lc ON lc.id = d.case_id
       WHERE ${where.join(' AND ')}
       ORDER BY d.disbursement_date DESC`
    )
    .all(...params) as any[];

  const summary = computeAccountingSummary(vouchers, currency);

  const today = new Date().toISOString().slice(0, 10);
  const recurring = db
    .prepare(
      `SELECT r.*, ec.name_ar AS category_name
       FROM recurring_expenses r
       LEFT JOIN expense_categories ec ON ec.id = r.category_id
       WHERE r.is_active = 1
       ORDER BY r.next_due_date ASC`
    )
    .all()
    .map((r: any) => ({
      ...r,
      dueStatus: evaluateRecurringDueStatus(r.next_due_date, r.alert_days_before, today),
    }));

  const dueAlerts = recurring.filter((r: any) => r.dueStatus.state === 'overdue' || r.dueStatus.state === 'due_soon');

  // Period comparison (last two distinct months available)
  const months = summary.byMonth;
  const periodComparison =
    months.length >= 2
      ? {
          current: months[months.length - 1],
          previous: months[months.length - 2],
          deltaFirmOperating: months[months.length - 1].firmOperating - months[months.length - 2].firmOperating,
          deltaTotal: months[months.length - 1].total - months[months.length - 2].total,
        }
      : null;

  // Daily breakdown for report #1
  const dailyMap = new Map<string, { date: string; firmOperating: number; clientBillable: number; total: number }>();
  for (const v of vouchers) {
    if (v.currency !== currency || v.status !== 'paid') continue;
    const d = v.disbursement_date;
    const prev = dailyMap.get(d) || { date: d, firmOperating: 0, clientBillable: 0, total: 0 };
    const bucket = resolveAccountingBucket(v.expense_category_code || (v.client_id ? 'client' : 'office'));
    if (bucket === 'client_billable') prev.clientBillable += Number(v.amount) || 0;
    else prev.firmOperating += Number(v.amount) || 0;
    prev.total += Number(v.amount) || 0;
    dailyMap.set(d, prev);
  }

  // Yearly breakdown for report #3
  const yearlyMap = new Map<string, { year: string; firmOperating: number; clientBillable: number; total: number }>();
  for (const m of summary.byMonth) {
    const yr = m.month.slice(0, 4);
    const prev = yearlyMap.get(yr) || { year: yr, firmOperating: 0, clientBillable: 0, total: 0 };
    prev.firmOperating += m.firmOperating;
    prev.clientBillable += m.clientBillable;
    prev.total += m.total;
    yearlyMap.set(yr, prev);
  }

  res.json({
    currency,
    summary,
    daily: Array.from(dailyMap.values()).sort((a, b) => b.date.localeCompare(a.date)),
    yearly: Array.from(yearlyMap.values()).sort((a, b) => b.year.localeCompare(a.year)),
    periodComparison,
    recurring,
    dueAlerts,
    rows: vouchers.filter((v) => v.currency === currency),
  });
});

export default router;

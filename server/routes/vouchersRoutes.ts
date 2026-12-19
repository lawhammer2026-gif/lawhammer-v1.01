import { Router } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { db, newId, recordAuditLog } from '../db/database';
import {
  PRIVATE_DOC_UPLOAD_DIR,
  nextDocumentNumber,
  recordDocumentApproval,
  recordDocumentAudit,
} from '../db/documentsDb';
import {
  getVoucherLineItems,
  replaceVoucherLineItems,
} from '../db/vouchersDb';
import { requireAuth, requireRoles, sanitizeText } from '../security/middleware';
import { signAttachmentToken } from '../security/crypto';
import { getSupabaseAdmin } from '../services/supabaseClient';
import {
  amountToArabicWords,
  amountToEnglishWords,
  calculateClientFinancialSummary,
  computeReceiptBalances,
  type CurrencyCode,
} from '../../src/lib/documents';
import { resolveAccountingBucket } from '../../src/lib/accounting';
import {
  canApproveVoucher,
  canCancelOrReverseVoucher,
  canIssueVoucher,
  canMarkPaymentVoucherPaid,
  isValidVoucherTransition,
  isVoucherLocked,
  resolveVoucherTotals,
  type UnifiedVoucherStatus,
  type VoucherType,
} from '../../src/lib/vouchers';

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

router.use(requireAuth);

function mapSignedAttachment(att: any) {
  return {
    id: att.id,
    attachment_kind: att.attachment_kind,
    original_name: att.original_name,
    mime_type: att.mime_type,
    size_bytes: att.size_bytes,
    created_at: att.created_at,
    signedUrl: `/api/admin/documents/attachments/download/${att.id}?token=${encodeURIComponent(
      signAttachmentToken(att.id, 1800)
    )}`,
  };
}

function getProfileFullName(profileId: string | null | undefined): string | null {
  if (!profileId) return null;
  const row = db.prepare('SELECT full_name FROM profiles WHERE id = ?').get(profileId) as
    | { full_name?: string }
    | undefined;
  return row?.full_name || null;
}

function enrichReceipt(row: any) {
  const attachments = db
    .prepare(
      "SELECT * FROM document_attachments WHERE entity_type = 'receipts' AND entity_id = ? ORDER BY created_at DESC"
    )
    .all(row.id)
    .map(mapSignedAttachment);
  const lineItems = getVoucherLineItems('receipt', row.id);
  return {
    ...row,
    voucherType: 'receipt' as const,
    number: row.receipt_number,
    date: row.issue_date,
    partyName: row.payer_name || row.client_name || '',
    partyType: row.payer_type || row.client_type || 'individual',
    partyPhone: row.payer_phone || row.client_phone || '',
    createdByName: getProfileFullName(row.created_by) || row.received_by_name,
    approvedByNameResolved: getProfileFullName(row.approved_by) || null,
    lineItems,
    attachments,
    pdfUrl: row.pdf_attachment_id
      ? `/api/admin/documents/attachments/download/${row.pdf_attachment_id}?token=${encodeURIComponent(
          signAttachmentToken(row.pdf_attachment_id, 1800)
        )}`
      : null,
  };
}

function enrichPayment(row: any) {
  const attachments = db
    .prepare(
      "SELECT * FROM document_attachments WHERE entity_type = 'disbursement_vouchers' AND entity_id = ? ORDER BY created_at DESC"
    )
    .all(row.id)
    .map(mapSignedAttachment);
  const disbAtts = db
    .prepare('SELECT * FROM disbursement_attachments WHERE disbursement_id = ? ORDER BY created_at DESC')
    .all(row.id)
    .map((att: any) => ({
      id: att.id,
      attachment_kind: att.attachment_kind,
      original_name: att.original_name,
      mime_type: att.mime_type,
      size_bytes: att.size_bytes,
      created_at: att.created_at,
      signedUrl: `/api/admin/accounting/attachments/download/${att.id}?token=${encodeURIComponent(
        signAttachmentToken(att.id, 1800)
      )}`,
    }));
  const lineItems = getVoucherLineItems('payment', row.id);
  return {
    ...row,
    voucherType: 'payment' as const,
    number: row.voucher_number,
    date: row.disbursement_date,
    partyName: row.beneficiary_name || '',
    partyType: row.beneficiary_type || 'individual',
    partyPhone: row.beneficiary_phone || '',
    createdByName: getProfileFullName(row.created_by) || row.executed_by_name,
    approvedByNameResolved: row.approved_by_name || getProfileFullName(row.approved_by) || null,
    lineItems,
    attachments: [...attachments, ...disbAtts],
    pdfUrl: row.pdf_attachment_id
      ? `/api/admin/documents/attachments/download/${row.pdf_attachment_id}?token=${encodeURIComponent(
          signAttachmentToken(row.pdf_attachment_id, 1800)
        )}`
      : null,
  };
}

// =========================================================================
// Combined Lookups for Financial Vouchers Form
// =========================================================================
router.get(
  '/lookups',
  requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'ACCOUNTANT', 'LAWYER'),
  (_req, res) => {
    const receiptReasons = db
      .prepare(
        "SELECT * FROM document_lookup_items WHERE lookup_group = 'receipt_reason' AND is_active = 1 ORDER BY display_order ASC, label_ar ASC"
      )
      .all();
    const expenseCategories = db
      .prepare('SELECT * FROM expense_categories WHERE is_active = 1 ORDER BY display_order ASC')
      .all();
    const expenseTypes = db
      .prepare('SELECT * FROM expense_types WHERE is_active = 1 ORDER BY display_order ASC, name_ar ASC')
      .all();
    const costCenters = db
      .prepare('SELECT * FROM expense_centers WHERE is_active = 1 ORDER BY display_order ASC')
      .all();
    const clients = db
      .prepare('SELECT id, client_code, client_type, full_name, company_name, phone FROM clients WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 200')
      .all();
    const contracts = db
      .prepare('SELECT id, contract_number, client_id, title, fee_amount, currency, status FROM client_contracts WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 200')
      .all();
    const cases = db
      .prepare('SELECT id, title, title_en, category, category_en FROM legal_cases WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 200')
      .all();

    res.json({
      receiptReasons,
      expenseCategories,
      expenseTypes,
      costCenters,
      clients,
      contracts,
      cases,
    });
  }
);

// =========================================================================
// Unified Searchable & Filterable List of ALL Receipt & Payment Vouchers
// =========================================================================
router.get(
  '/',
  requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'ACCOUNTANT', 'LAWYER'),
  (req, res) => {
    const typeFilter = String(req.query.type || 'all');
    const statusFilter = String(req.query.status || 'all');
    const methodFilter = String(req.query.payment_method || 'all');
    const categoryFilter = String(req.query.category || 'all');
    const currencyFilter = String(req.query.currency || 'all');
    const q = sanitizeText(String(req.query.q || ''), 120).toLowerCase();
    const staffQ = sanitizeText(String(req.query.staff || ''), 100).toLowerCase();
    const fromDate = sanitizeText(String(req.query.fromDate || ''), 20);
    const toDate = sanitizeText(String(req.query.toDate || ''), 20);
    const minAmount = req.query.minAmount !== undefined && req.query.minAmount !== '' ? Number(req.query.minAmount) : null;
    const maxAmount = req.query.maxAmount !== undefined && req.query.maxAmount !== '' ? Number(req.query.maxAmount) : null;
    const isLawyerOnly = req.authUser!.role === 'LAWYER';

    let results: any[] = [];

    if (typeFilter === 'all' || typeFilter === 'receipt') {
      const rWhere: string[] = ['1 = 1'];
      const rParams: any[] = [];
      if (isLawyerOnly) {
        rWhere.push('r.created_by = ?');
        rParams.push(req.authUser!.profileId);
      }
      if (statusFilter !== 'all') {
        rWhere.push('r.status = ?');
        rParams.push(statusFilter);
      }
      if (methodFilter !== 'all') {
        rWhere.push('r.payment_method = ?');
        rParams.push(methodFilter);
      }
      if (currencyFilter === 'IQD' || currencyFilter === 'USD') {
        rWhere.push('r.currency = ?');
        rParams.push(currencyFilter);
      }
      if (fromDate) {
        rWhere.push('r.issue_date >= ?');
        rParams.push(fromDate);
      }
      if (toDate) {
        rWhere.push('r.issue_date <= ?');
        rParams.push(toDate);
      }
      if (minAmount !== null && Number.isFinite(minAmount)) {
        rWhere.push('r.amount >= ?');
        rParams.push(minAmount);
      }
      if (maxAmount !== null && Number.isFinite(maxAmount)) {
        rWhere.push('r.amount <= ?');
        rParams.push(maxAmount);
      }
      if (categoryFilter === 'all') {
        const receipts = db
          .prepare(
            `SELECT r.*, c.full_name AS client_name, c.client_type AS client_type, c.phone AS client_phone,
                    ct.contract_number AS contract_number, lc.title AS case_title
             FROM receipts r
             LEFT JOIN clients c ON c.id = r.client_id
             LEFT JOIN client_contracts ct ON ct.id = r.contract_id
             LEFT JOIN legal_cases lc ON lc.id = r.case_id
             WHERE ${rWhere.join(' AND ')}
             ORDER BY r.created_at DESC LIMIT 300`
          )
          .all(...rParams)
          .map(enrichReceipt);
        results.push(...receipts);
      }
    }

    if (typeFilter === 'all' || typeFilter === 'payment') {
      const pWhere: string[] = ['1 = 1'];
      const pParams: any[] = [];
      if (isLawyerOnly) {
        pWhere.push('d.created_by = ?');
        pParams.push(req.authUser!.profileId);
      }
      if (statusFilter !== 'all') {
        pWhere.push('d.status = ?');
        pParams.push(statusFilter);
      }
      if (methodFilter !== 'all') {
        pWhere.push('d.payment_method = ?');
        pParams.push(methodFilter);
      }
      if (categoryFilter !== 'all') {
        pWhere.push('ec.code = ?');
        pParams.push(categoryFilter);
      }
      if (currencyFilter === 'IQD' || currencyFilter === 'USD') {
        pWhere.push('d.currency = ?');
        pParams.push(currencyFilter);
      }
      if (fromDate) {
        pWhere.push('d.disbursement_date >= ?');
        pParams.push(fromDate);
      }
      if (toDate) {
        pWhere.push('d.disbursement_date <= ?');
        pParams.push(toDate);
      }
      if (minAmount !== null && Number.isFinite(minAmount)) {
        pWhere.push('d.amount >= ?');
        pParams.push(minAmount);
      }
      if (maxAmount !== null && Number.isFinite(maxAmount)) {
        pWhere.push('d.amount <= ?');
        pParams.push(maxAmount);
      }
      const payments = db
        .prepare(
          `SELECT d.*,
                  c.full_name AS client_name,
                  ct.contract_number AS contract_number,
                  lc.title AS case_title,
                  ec.code AS expense_category_code,
                  ec.name_ar AS expense_category_name,
                  ec.accounting_bucket AS accounting_bucket,
                  cc.name_ar AS cost_center_name
           FROM disbursement_vouchers d
           LEFT JOIN clients c ON c.id = d.client_id
           LEFT JOIN client_contracts ct ON ct.id = d.contract_id
           LEFT JOIN legal_cases lc ON lc.id = d.case_id
           LEFT JOIN expense_categories ec ON ec.id = d.expense_category_id
           LEFT JOIN expense_centers cc ON cc.id = d.cost_center_id
           WHERE ${pWhere.join(' AND ')}
           ORDER BY d.created_at DESC LIMIT 300`
        )
        .all(...pParams)
        .map(enrichPayment);
      results.push(...payments);
    }

    if (q) {
      results = results.filter((v) => {
        const hay = [
          v.number,
          v.partyName,
          v.receipt_reason,
          v.expense_type,
          v.description,
          v.client_name,
          v.contract_number,
          v.case_title,
          v.invoice_number,
          v.request_reference,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return hay.includes(q);
      });
    }

    if (staffQ) {
      results = results.filter((v) => {
        const hay = [v.createdByName, v.received_by_name, v.executed_by_name, v.approvedByNameResolved]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return hay.includes(staffQ);
      });
    }

    results.sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));
    res.json({ vouchers: results.slice(0, 300) });
  }
);

// =========================================================================
// Voucher Detail + Audit & Approval History
// =========================================================================
router.get(
  '/:type/:id',
  requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'ACCOUNTANT', 'LAWYER'),
  (req, res) => {
    const type = req.params.type as VoucherType;
    if (type !== 'receipt' && type !== 'payment') {
      return res.status(400).json({ error: 'نوع السند غير صالح.' });
    }
    const entityType = type === 'receipt' ? 'receipts' : 'disbursement_vouchers';
    const row =
      type === 'receipt'
        ? db
            .prepare(
              `SELECT r.*, c.full_name AS client_name, c.client_type AS client_type, c.phone AS client_phone,
                      ct.contract_number AS contract_number, lc.title AS case_title
               FROM receipts r
               LEFT JOIN clients c ON c.id = r.client_id
               LEFT JOIN client_contracts ct ON ct.id = r.contract_id
               LEFT JOIN legal_cases lc ON lc.id = r.case_id
               WHERE r.id = ?`
            )
            .get(req.params.id)
        : db
            .prepare(
              `SELECT d.*, c.full_name AS client_name, ct.contract_number AS contract_number, lc.title AS case_title,
                      ec.code AS expense_category_code, ec.name_ar AS expense_category_name,
                      ec.accounting_bucket AS accounting_bucket, cc.name_ar AS cost_center_name
               FROM disbursement_vouchers d
               LEFT JOIN clients c ON c.id = d.client_id
               LEFT JOIN client_contracts ct ON ct.id = d.contract_id
               LEFT JOIN legal_cases lc ON lc.id = d.case_id
               LEFT JOIN expense_categories ec ON ec.id = d.expense_category_id
               LEFT JOIN expense_centers cc ON cc.id = d.cost_center_id
               WHERE d.id = ?`
            )
            .get(req.params.id);

    if (!row) return res.status(404).json({ error: 'السند المالي غير موجود.' });
    if (req.authUser!.role === 'LAWYER' && (row as any).created_by !== req.authUser!.profileId) {
      return res.status(403).json({ error: 'لا تملك صلاحية الاطلاع على سندات مستخدم آخر.' });
    }

    const approvals = db
      .prepare('SELECT * FROM document_approvals WHERE entity_type = ? AND entity_id = ? ORDER BY created_at DESC')
      .all(entityType, req.params.id);
    const auditLogs = db
      .prepare('SELECT * FROM document_audit_logs WHERE entity_type = ? AND entity_id = ? ORDER BY created_at DESC LIMIT 100')
      .all(entityType, req.params.id);

    res.json({
      voucher: type === 'receipt' ? enrichReceipt(row) : enrichPayment(row),
      approvals,
      auditLogs,
    });
  }
);

// =========================================================================
// Helper: Compute server-authoritative receipt balances if linked to client/contract
// =========================================================================
function computeServerReceiptBalances(
  clientId: string | null,
  contractId: string | null,
  fundBucket: string,
  currency: CurrencyCode,
  amount: number,
  fallbackPrevious: number
): { previousBalance: number; remainingBalance: number } {
  if (fundBucket !== 'firm_fee') {
    return { previousBalance: 0, remainingBalance: 0 };
  }
  if (!clientId) {
    const prev = Math.max(0, Number(fallbackPrevious) || 0);
    return { previousBalance: prev, remainingBalance: Math.max(0, prev - amount) };
  }
  let agreedTotal = 0;
  let priorPaid = 0;
  if (contractId) {
    const ct = db.prepare('SELECT fee_amount FROM client_contracts WHERE id = ?').get(contractId) as any;
    agreedTotal = Number(ct?.fee_amount) || 0;
    const paidRow = db
      .prepare(
        "SELECT COALESCE(SUM(amount), 0) AS total FROM receipts WHERE contract_id = ? AND currency = ? AND fund_bucket = 'firm_fee' AND status NOT IN ('cancelled','reversed')"
      )
      .get(contractId, currency) as any;
    priorPaid = Number(paidRow?.total) || 0;
  } else {
    const txRows = db
      .prepare('SELECT * FROM client_transactions WHERE client_id = ? AND currency = ?')
      .all(clientId, currency) as any[];
    const summary = calculateClientFinancialSummary(txRows);
    agreedTotal = summary.totalAgreedFees;
    priorPaid = summary.totalFeeReceipts;
  }
  if (agreedTotal === 0 && fallbackPrevious > 0) {
    return { previousBalance: fallbackPrevious, remainingBalance: Math.max(0, fallbackPrevious - amount) };
  }
  const { previousBalance, remainingBalance } = computeReceiptBalances(agreedTotal, priorPaid, amount);
  return { previousBalance, remainingBalance };
}

// =========================================================================
// CREATE OFFICIAL RECEIPT VOUCHER (LH-REC-YYYY-00001)
// =========================================================================
router.post(
  '/receipts',
  requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'ACCOUNTANT', 'LAWYER'),
  (req, res) => {
    const currency: CurrencyCode = req.body?.currency === 'USD' ? 'USD' : 'IQD';
    const useLineItems = req.body?.use_line_items === true;

    // Server strictly recalculates & validates amount — NEVER trusts client totals
    const totals = resolveVoucherTotals({
      currency,
      useLineItems,
      directAmount: req.body?.amount,
      lineItems: Array.isArray(req.body?.line_items) ? req.body.line_items : [],
      discountAmount: req.body?.discount_amount ?? 0,
      additionalCharges: req.body?.additional_charges ?? 0,
    });
    if (!totals.ok) {
      return res.status(400).json({ error: totals.errorAr || 'المبلغ غير صالح.' });
    }

    const clientId = req.body?.client_id ? String(req.body.client_id).trim() || null : null;
    const client = clientId
      ? (db.prepare('SELECT * FROM clients WHERE id = ? AND deleted_at IS NULL').get(clientId) as any)
      : null;

    const payerName = sanitizeText(req.body?.payer_name || client?.full_name || '', 180);
    if (payerName.length < 2) {
      return res.status(400).json({ error: 'يرجى إدخال اسم الشخص أو الشركة في حقل «استلمنا من».' });
    }
    const payerType = ['company', 'office', 'individual', 'organization'].includes(req.body?.payer_type)
      ? req.body.payer_type
      : client?.client_type || 'individual';
    const payerPhone = sanitizeText(req.body?.payer_phone || client?.phone || '', 40) || null;
    const contractId = req.body?.contract_id ? String(req.body.contract_id).trim() || null : null;
    const caseId = req.body?.case_id ? String(req.body.case_id).trim() || null : null;
    const requestRef = sanitizeText(req.body?.request_reference || '', 100) || null;
    const receiptReason = sanitizeText(req.body?.receipt_reason || 'أتعاب استشارة قانونية', 180);

    // Infer fund_bucket strictly from editable lookup if matching, else explicit input
    const lookupRow = db
      .prepare("SELECT fund_bucket FROM document_lookup_items WHERE lookup_group = 'receipt_reason' AND label_ar = ?")
      .get(receiptReason) as { fund_bucket?: string } | undefined;
    const fundBucket =
      req.body?.fund_bucket === 'client_trust_fund' || lookupRow?.fund_bucket === 'client_trust_fund'
        ? 'client_trust_fund'
        : 'firm_fee';

    const paymentMethod = ['cash', 'bank_transfer', 'cheque', 'electronic', 'other'].includes(req.body?.payment_method)
      ? req.body.payment_method
      : 'cash';

    const { previousBalance, remainingBalance } = computeServerReceiptBalances(
      client?.id || null,
      contractId,
      fundBucket,
      currency,
      totals.amount,
      Math.max(0, Number(req.body?.previous_balance) || 0)
    );

    const wordsAr = amountToArabicWords(totals.amount, currency);
    const wordsEn = amountToEnglishWords(totals.amount, currency);
    const id = newId();
    const now = new Date().toISOString();
    const issueDate = sanitizeText(req.body?.issue_date || now.slice(0, 10), 20);
    const receiptNumber = nextDocumentNumber('REC');
    const initialStatus: UnifiedVoucherStatus =
      req.body?.submit_for_approval === true ? 'pending_approval' : 'draft';

    db.exec('BEGIN IMMEDIATE;');
    try {
      db.prepare(
        `INSERT INTO receipts (
          id, receipt_number, issue_date, client_id, contract_id, case_id, request_reference,
          payer_name, payer_type, payer_phone, fund_bucket, amount, currency,
          has_line_items, subtotal, discount_amount, additional_charges,
          amount_words_ar, amount_words_en, payment_method, payment_account,
          receipt_reason, description, period_label, notes, previous_balance, remaining_balance,
          received_by_name, accountant_name, language, status, use_letterhead,
          created_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        receiptNumber,
        issueDate,
        client?.id || null,
        contractId,
        caseId,
        requestRef,
        payerName,
        payerType,
        payerPhone,
        fundBucket,
        totals.amount,
        currency,
        useLineItems ? 1 : 0,
        totals.subtotal,
        totals.discountAmount,
        totals.additionalCharges,
        wordsAr,
        wordsEn,
        paymentMethod,
        sanitizeText(req.body?.payment_account || '', 120) || null,
        receiptReason,
        sanitizeText(req.body?.description || '', 1000) || null,
        sanitizeText(req.body?.period_label || '', 120) || null,
        sanitizeText(req.body?.notes || '', 1500) || null,
        previousBalance,
        remainingBalance,
        sanitizeText(req.body?.received_by_name || req.authUser!.fullName, 160),
        sanitizeText(req.body?.accountant_name || req.authUser!.fullName, 160),
        req.body?.language === 'en' ? 'en' : 'ar',
        initialStatus,
        req.body?.use_letterhead === false ? 0 : 1,
        req.authUser!.profileId,
        now,
        now
      );

      if (useLineItems && totals.computedTable) {
        replaceVoucherLineItems('receipt', id, totals.computedTable.rows);
      }

      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }

    recordDocumentApproval({
      entityType: 'receipts',
      entityId: id,
      fromStatus: null,
      toStatus: initialStatus,
      decision: 'submit',
      comment: 'Created official receipt voucher',
      actorProfileId: req.authUser!.profileId,
      actorUsername: req.authUser!.username,
      actorRole: req.authUser!.role,
    });
    recordDocumentAudit({
      entityType: 'receipts',
      entityId: id,
      referenceNumber: receiptNumber,
      action: 'RECEIPT_CREATED',
      actorProfileId: req.authUser!.profileId,
      actorUsername: req.authUser!.username,
      actorRole: req.authUser!.role,
      details: { amount: totals.amount, currency, fundBucket, useLineItems },
    });

    const saved = db
      .prepare(
        `SELECT r.*, c.full_name AS client_name, c.client_type AS client_type, c.phone AS client_phone,
                ct.contract_number AS contract_number, lc.title AS case_title
         FROM receipts r
         LEFT JOIN clients c ON c.id = r.client_id
         LEFT JOIN client_contracts ct ON ct.id = r.contract_id
         LEFT JOIN legal_cases lc ON lc.id = r.case_id
         WHERE r.id = ?`
      )
      .get(id);
    return res.status(201).json(enrichReceipt(saved));
  }
);

// =========================================================================
// CREATE OFFICIAL PAYMENT VOUCHER (LH-DIS-YYYY-00001)
// Client & Case are STRICTLY OPTIONAL (supports Office & Company expenses!)
// =========================================================================
router.post(
  '/payments',
  requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'ACCOUNTANT', 'LAWYER'),
  (req, res) => {
    const currency: CurrencyCode = req.body?.currency === 'USD' ? 'USD' : 'IQD';
    const useLineItems = req.body?.use_line_items === true;

    const totals = resolveVoucherTotals({
      currency,
      useLineItems,
      directAmount: req.body?.amount,
      lineItems: Array.isArray(req.body?.line_items) ? req.body.line_items : [],
      discountAmount: req.body?.discount_amount ?? 0,
      additionalCharges: req.body?.additional_charges ?? 0,
    });
    if (!totals.ok) {
      return res.status(400).json({ error: totals.errorAr || 'المبلغ غير صالح.' });
    }

    const beneficiaryName = sanitizeText(req.body?.beneficiary_name || '', 180);
    if (beneficiaryName.length < 2) {
      return res.status(400).json({ error: 'يرجى إدخال اسم المستفيد في حقل «صُرف إلى».' });
    }

    const beneficiaryType = ['company', 'office', 'individual', 'organization'].includes(req.body?.beneficiary_type)
      ? req.body.beneficiary_type
      : 'individual';

    // Category lookup (office / company / client / case)
    const catCodeInput = sanitizeText(req.body?.expense_category_code || '', 40);
    let category: any = null;
    if (req.body?.expense_category_id) {
      category = db.prepare('SELECT * FROM expense_categories WHERE id = ?').get(req.body.expense_category_id);
    } else if (catCodeInput) {
      category = db.prepare('SELECT * FROM expense_categories WHERE code = ?').get(catCodeInput);
    }
    if (!category) {
      category = db.prepare("SELECT * FROM expense_categories WHERE code = 'office'").get();
    }

    const clientId = req.body?.client_id ? String(req.body.client_id).trim() || null : null;
    const caseId = req.body?.case_id ? String(req.body.case_id).trim() || null : null;
    const contractId = req.body?.contract_id ? String(req.body.contract_id).trim() || null : null;
    const requestRef = sanitizeText(req.body?.request_reference || '', 100) || null;
    const expenseNature = req.body?.expense_nature === 'fixed' ? 'fixed' : 'variable';
    const paymentMethod = ['cash', 'bank_transfer', 'cheque', 'electronic', 'other'].includes(req.body?.payment_method)
      ? req.body.payment_method
      : 'cash';

    const expenseTypeRow = req.body?.expense_type_id
      ? (db.prepare('SELECT * FROM expense_types WHERE id = ?').get(req.body.expense_type_id) as any)
      : null;
    const expenseTypeLabel = sanitizeText(
      req.body?.expense_type || expenseTypeRow?.name_ar || category?.name_ar || 'مصروف عام',
      160
    );

    const id = newId();
    const now = new Date().toISOString();
    const disbDate = sanitizeText(req.body?.disbursement_date || now.slice(0, 10), 20);
    const voucherNumber = nextDocumentNumber('DIS');
    const initialStatus: UnifiedVoucherStatus =
      req.body?.submit_for_approval === true ? 'pending_approval' : 'draft';

    const wordsAr = amountToArabicWords(totals.amount, currency);
    const wordsEn = amountToEnglishWords(totals.amount, currency);

    db.exec('BEGIN IMMEDIATE;');
    try {
      db.prepare(
        `INSERT INTO disbursement_vouchers (
          id, voucher_number, disbursement_date, client_id, contract_id, case_id, request_reference,
          expense_category_id, expense_type_id, cost_center_id, expense_nature,
          beneficiary_type, beneficiary_entity, beneficiary_name, beneficiary_phone, government_entity,
          expense_type, description, amount, currency, has_line_items, subtotal, discount_amount, additional_charges,
          amount_words_ar, amount_words_en, payment_method, payment_account, invoice_number,
          executed_by_name, approved_by_name, internal_notes, visible_to_client, is_internal_voucher_notice,
          language, status, use_letterhead, created_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, 1, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        voucherNumber,
        disbDate,
        clientId,
        contractId,
        caseId,
        requestRef,
        category?.id || null,
        expenseTypeRow?.id || null,
        req.body?.cost_center_id || null,
        expenseNature,
        beneficiaryType,
        sanitizeText(req.body?.beneficiary_entity || '', 180) || null,
        beneficiaryName,
        sanitizeText(req.body?.beneficiary_phone || '', 40) || null,
        sanitizeText(req.body?.government_entity || '', 180) || null,
        expenseTypeLabel,
        sanitizeText(req.body?.description || expenseTypeLabel, 1200),
        totals.amount,
        currency,
        useLineItems ? 1 : 0,
        totals.subtotal,
        totals.discountAmount,
        totals.additionalCharges,
        wordsAr,
        wordsEn,
        paymentMethod,
        sanitizeText(req.body?.payment_account || '', 120) || null,
        sanitizeText(req.body?.invoice_number || '', 100) || null,
        sanitizeText(req.body?.executed_by_name || req.authUser!.fullName, 160),
        sanitizeText(req.body?.internal_notes || req.body?.notes || '', 1500) || null,
        clientId || caseId ? 1 : 0,
        req.body?.language === 'en' ? 'en' : 'ar',
        initialStatus,
        req.body?.use_letterhead === false ? 0 : 1,
        req.authUser!.profileId,
        now,
        now
      );

      if (useLineItems && totals.computedTable) {
        replaceVoucherLineItems('payment', id, totals.computedTable.rows);
      }

      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }

    recordDocumentApproval({
      entityType: 'disbursement_vouchers',
      entityId: id,
      fromStatus: null,
      toStatus: initialStatus,
      decision: 'submit',
      comment: 'Created official payment voucher',
      actorProfileId: req.authUser!.profileId,
      actorUsername: req.authUser!.username,
      actorRole: req.authUser!.role,
    });
    recordDocumentAudit({
      entityType: 'disbursement_vouchers',
      entityId: id,
      referenceNumber: voucherNumber,
      action: 'PAYMENT_VOUCHER_CREATED',
      actorProfileId: req.authUser!.profileId,
      actorUsername: req.authUser!.username,
      actorRole: req.authUser!.role,
      details: {
        amount: totals.amount,
        currency,
        categoryCode: category?.code,
        accountingBucket: resolveAccountingBucket(category?.code),
        useLineItems,
      },
    });

    const saved = db
      .prepare(
        `SELECT d.*, c.full_name AS client_name, ct.contract_number AS contract_number, lc.title AS case_title,
                ec.code AS expense_category_code, ec.name_ar AS expense_category_name,
                ec.accounting_bucket AS accounting_bucket, cc.name_ar AS cost_center_name
         FROM disbursement_vouchers d
         LEFT JOIN clients c ON c.id = d.client_id
         LEFT JOIN client_contracts ct ON ct.id = d.contract_id
         LEFT JOIN legal_cases lc ON lc.id = d.case_id
         LEFT JOIN expense_categories ec ON ec.id = d.expense_category_id
         LEFT JOIN expense_centers cc ON cc.id = d.cost_center_id
         WHERE d.id = ?`
      )
      .get(id);
    return res.status(201).json(enrichPayment(saved));
  }
);

// =========================================================================
// UPDATE DRAFT / PENDING VOUCHER (STRICTLY BLOCKS APPROVED/ISSUED/PAID!)
// =========================================================================
router.put(
  '/:type/:id',
  requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'ACCOUNTANT', 'LAWYER'),
  (req, res) => {
    const type = req.params.type as VoucherType;
    if (type !== 'receipt' && type !== 'payment') {
      return res.status(400).json({ error: 'نوع السند غير صالح.' });
    }
    const table = type === 'receipt' ? 'receipts' : 'disbursement_vouchers';
    const existing = db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(req.params.id) as any;
    if (!existing) return res.status(404).json({ error: 'السند غير موجود.' });
    if (isVoucherLocked(existing.status)) {
      return res.status(409).json({
        error: 'لا يُسمح بتعديل مبلغ أو بيانات سند معتمد أو صادر أو مدفوع بصمت. استخدم الإلغاء الموثق أو السند العكسي.',
      });
    }
    if (req.authUser!.role === 'LAWYER' && existing.created_by !== req.authUser!.profileId) {
      return res.status(403).json({ error: 'لا تملك صلاحية تعديل سند مستخدم آخر.' });
    }

    const currency: CurrencyCode = req.body?.currency === 'USD' ? 'USD' : 'IQD';
    const useLineItems = req.body?.use_line_items === true;
    const totals = resolveVoucherTotals({
      currency,
      useLineItems,
      directAmount: req.body?.amount,
      lineItems: Array.isArray(req.body?.line_items) ? req.body.line_items : [],
      discountAmount: req.body?.discount_amount ?? 0,
      additionalCharges: req.body?.additional_charges ?? 0,
    });
    if (!totals.ok) {
      return res.status(400).json({ error: totals.errorAr || 'المبلغ غير صالح.' });
    }

    const now = new Date().toISOString();
    const wordsAr = amountToArabicWords(totals.amount, currency);
    const wordsEn = amountToEnglishWords(totals.amount, currency);
    const paymentMethod = ['cash', 'bank_transfer', 'cheque', 'electronic', 'other'].includes(req.body?.payment_method)
      ? req.body.payment_method
      : existing.payment_method;

    db.exec('BEGIN IMMEDIATE;');
    try {
      if (type === 'receipt') {
        const clientId = req.body?.client_id !== undefined ? req.body.client_id || null : existing.client_id;
        const contractId = req.body?.contract_id !== undefined ? req.body.contract_id || null : existing.contract_id;
        const fundBucket = req.body?.fund_bucket === 'client_trust_fund' ? 'client_trust_fund' : 'firm_fee';
        const { previousBalance, remainingBalance } = computeServerReceiptBalances(
          clientId,
          contractId,
          fundBucket,
          currency,
          totals.amount,
          Math.max(0, Number(req.body?.previous_balance ?? existing.previous_balance) || 0)
        );
        db.prepare(
          `UPDATE receipts SET
            issue_date = ?, client_id = ?, contract_id = ?, case_id = ?, request_reference = ?,
            payer_name = ?, payer_type = ?, payer_phone = ?, fund_bucket = ?,
            amount = ?, currency = ?, has_line_items = ?, subtotal = ?, discount_amount = ?, additional_charges = ?,
            amount_words_ar = ?, amount_words_en = ?, payment_method = ?, payment_account = ?,
            receipt_reason = ?, description = ?, notes = ?, previous_balance = ?, remaining_balance = ?,
            received_by_name = ?, language = ?, use_letterhead = ?, updated_at = ?
           WHERE id = ?`
        ).run(
          sanitizeText(req.body?.issue_date ?? existing.issue_date, 20),
          clientId,
          contractId,
          req.body?.case_id !== undefined ? req.body.case_id || null : existing.case_id,
          sanitizeText(req.body?.request_reference ?? existing.request_reference ?? '', 100) || null,
          sanitizeText(req.body?.payer_name ?? existing.payer_name ?? '', 180),
          ['company', 'office', 'individual', 'organization'].includes(req.body?.payer_type)
            ? req.body.payer_type
            : existing.payer_type,
          sanitizeText(req.body?.payer_phone ?? existing.payer_phone ?? '', 40) || null,
          fundBucket,
          totals.amount,
          currency,
          useLineItems ? 1 : 0,
          totals.subtotal,
          totals.discountAmount,
          totals.additionalCharges,
          wordsAr,
          wordsEn,
          paymentMethod,
          sanitizeText(req.body?.payment_account ?? existing.payment_account ?? '', 120) || null,
          sanitizeText(req.body?.receipt_reason ?? existing.receipt_reason, 180),
          sanitizeText(req.body?.description ?? existing.description ?? '', 1000) || null,
          sanitizeText(req.body?.notes ?? existing.notes ?? '', 1500) || null,
          previousBalance,
          remainingBalance,
          sanitizeText(req.body?.received_by_name ?? existing.received_by_name, 160),
          req.body?.language === 'en' ? 'en' : 'ar',
          req.body?.use_letterhead === false ? 0 : 1,
          now,
          existing.id
        );
      } else {
        const catCode = sanitizeText(req.body?.expense_category_code || '', 40);
        const category = req.body?.expense_category_id
          ? db.prepare('SELECT id FROM expense_categories WHERE id = ?').get(req.body.expense_category_id)
          : catCode
          ? db.prepare('SELECT id FROM expense_categories WHERE code = ?').get(catCode)
          : null;
        db.prepare(
          `UPDATE disbursement_vouchers SET
            disbursement_date = ?, client_id = ?, contract_id = ?, case_id = ?, request_reference = ?,
            expense_category_id = ?, expense_type_id = ?, cost_center_id = ?, expense_nature = ?,
            beneficiary_type = ?, beneficiary_name = ?, beneficiary_phone = ?,
            expense_type = ?, description = ?, amount = ?, currency = ?,
            has_line_items = ?, subtotal = ?, discount_amount = ?, additional_charges = ?,
            amount_words_ar = ?, amount_words_en = ?, payment_method = ?, payment_account = ?,
            invoice_number = ?, executed_by_name = ?, internal_notes = ?, language = ?, use_letterhead = ?, updated_at = ?
           WHERE id = ?`
        ).run(
          sanitizeText(req.body?.disbursement_date ?? existing.disbursement_date, 20),
          req.body?.client_id !== undefined ? req.body.client_id || null : existing.client_id,
          req.body?.contract_id !== undefined ? req.body.contract_id || null : existing.contract_id,
          req.body?.case_id !== undefined ? req.body.case_id || null : existing.case_id,
          sanitizeText(req.body?.request_reference ?? existing.request_reference ?? '', 100) || null,
          (category as any)?.id ?? existing.expense_category_id,
          req.body?.expense_type_id !== undefined ? req.body.expense_type_id || null : existing.expense_type_id,
          req.body?.cost_center_id !== undefined ? req.body.cost_center_id || null : existing.cost_center_id,
          req.body?.expense_nature === 'fixed' ? 'fixed' : 'variable',
          ['company', 'office', 'individual', 'organization'].includes(req.body?.beneficiary_type)
            ? req.body.beneficiary_type
            : existing.beneficiary_type,
          sanitizeText(req.body?.beneficiary_name ?? existing.beneficiary_name, 180),
          sanitizeText(req.body?.beneficiary_phone ?? existing.beneficiary_phone ?? '', 40) || null,
          sanitizeText(req.body?.expense_type ?? existing.expense_type, 160),
          sanitizeText(req.body?.description ?? existing.description, 1200),
          totals.amount,
          currency,
          useLineItems ? 1 : 0,
          totals.subtotal,
          totals.discountAmount,
          totals.additionalCharges,
          wordsAr,
          wordsEn,
          paymentMethod,
          sanitizeText(req.body?.payment_account ?? existing.payment_account ?? '', 120) || null,
          sanitizeText(req.body?.invoice_number ?? existing.invoice_number ?? '', 100) || null,
          sanitizeText(req.body?.executed_by_name ?? existing.executed_by_name, 160),
          sanitizeText(req.body?.internal_notes ?? req.body?.notes ?? existing.internal_notes ?? '', 1500) || null,
          req.body?.language === 'en' ? 'en' : 'ar',
          req.body?.use_letterhead === false ? 0 : 1,
          now,
          existing.id
        );
      }

      replaceVoucherLineItems(type, existing.id, useLineItems && totals.computedTable ? totals.computedTable.rows : []);
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }

    recordDocumentAudit({
      entityType: table,
      entityId: existing.id,
      referenceNumber: type === 'receipt' ? existing.receipt_number : existing.voucher_number,
      action: `${type.toUpperCase()}_UPDATED`,
      actorProfileId: req.authUser!.profileId,
      actorUsername: req.authUser!.username,
      actorRole: req.authUser!.role,
      details: { previousAmount: existing.amount, newAmount: totals.amount, currency, useLineItems },
    });

    const refreshed =
      type === 'receipt'
        ? enrichReceipt(db.prepare('SELECT r.*, c.full_name AS client_name FROM receipts r LEFT JOIN clients c ON c.id = r.client_id WHERE r.id = ?').get(existing.id))
        : enrichPayment(
            db
              .prepare(
                `SELECT d.*, c.full_name AS client_name, ec.code AS expense_category_code, ec.name_ar AS expense_category_name, cc.name_ar AS cost_center_name
                 FROM disbursement_vouchers d
                 LEFT JOIN clients c ON c.id = d.client_id
                 LEFT JOIN expense_categories ec ON ec.id = d.expense_category_id
                 LEFT JOIN expense_centers cc ON cc.id = d.cost_center_id
                 WHERE d.id = ?`
              )
              .get(existing.id)
          );
    return res.json(refreshed);
  }
);

// =========================================================================
// UNIFIED WORKFLOW ENGINE (RBAC + Accounting Posting Separation!)
// =========================================================================
router.post(
  '/:type/:id/workflow',
  requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'ACCOUNTANT', 'LAWYER'),
  (req, res) => {
    const type = req.params.type as VoucherType;
    if (type !== 'receipt' && type !== 'payment') {
      return res.status(400).json({ error: 'نوع السند غير صالح.' });
    }
    const targetStatus = String(req.body?.targetStatus || '') as UnifiedVoucherStatus;
    const reason = sanitizeText(req.body?.reason || req.body?.comment || '', 500);
    const table = type === 'receipt' ? 'receipts' : 'disbursement_vouchers';
    const existing = db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(req.params.id) as any;
    if (!existing) return res.status(404).json({ error: 'السند غير موجود.' });

    if (!isValidVoucherTransition(type, existing.status, targetStatus)) {
      return res.status(409).json({ error: `انتقال غير مسموح من الحالة «${existing.status}» إلى «${targetStatus}».` });
    }

    // Strict RBAC checks per transition
    if (targetStatus === 'approved' && !canApproveVoucher(req.authUser!.role)) {
      return res.status(403).json({ error: 'اعتماد السند يتطلب صلاحية المدير العام أو السوبر أدمن.' });
    }
    if (targetStatus === 'issued' && !canIssueVoucher(req.authUser!.role)) {
      return res.status(403).json({ error: 'إصدار السند الرسمي يتطلب صلاحية المدير العام أو السوبر أدمن.' });
    }
    if (targetStatus === 'paid' && (type !== 'payment' || !canMarkPaymentVoucherPaid(req.authUser!.role))) {
      return res.status(403).json({ error: 'تسجيل الدفع الفعلي يتطلب صلاحية المحاسب أو المدير العام.' });
    }
    if (['cancelled', 'reversed', 'rejected'].includes(targetStatus)) {
      if (!canCancelOrReverseVoucher(req.authUser!.role)) {
        return res.status(403).json({ error: 'إلغاء أو عكس أو رفض السند يتطلب صلاحية المدير العام أو السوبر أدمن.' });
      }
      if (reason.length < 3) {
        return res.status(400).json({ error: 'يرجى ذكر سبب واضح وموثق للإلغاء أو العكس أو الرفض.' });
      }
    }

    const now = new Date().toISOString();
    const refNo = type === 'receipt' ? existing.receipt_number : existing.voucher_number;

    db.exec('BEGIN IMMEDIATE;');
    try {
      if (type === 'receipt') {
        db.prepare(
          `UPDATE receipts SET
            status = ?,
            reversal_reason = ?,
            reversed_by = ?,
            reversed_at = ?,
            approved_by = ?,
            approved_at = ?,
            updated_at = ?
           WHERE id = ?`
        ).run(
          targetStatus,
          ['cancelled', 'reversed'].includes(targetStatus) ? reason : existing.reversal_reason,
          ['cancelled', 'reversed'].includes(targetStatus) ? req.authUser!.profileId : existing.reversed_by,
          ['cancelled', 'reversed'].includes(targetStatus) ? now : existing.reversed_at,
          ['approved', 'issued'].includes(targetStatus) ? req.authUser!.profileId : existing.approved_by,
          ['approved', 'issued'].includes(targetStatus) ? now : existing.approved_at,
          now,
          existing.id
        );

        // Post receipt to client ledger on approve/issue ONLY if linked to a client!
        if ((targetStatus === 'approved' || targetStatus === 'issued') && existing.client_id) {
          const existsTx = db
            .prepare("SELECT id FROM client_transactions WHERE reference_type = 'receipt' AND reference_id = ?")
            .get(existing.id);
          if (!existsTx) {
            db.prepare(
              `INSERT INTO client_transactions (id, client_id, contract_id, case_id, transaction_type, reference_type, reference_id, reference_number, transaction_date, description, amount, currency, status, created_by, created_at)
               VALUES (?, ?, ?, ?, ?, 'receipt', ?, ?, ?, ?, ?, ?, ?, ?, ?)`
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
              targetStatus,
              req.authUser!.profileId,
              now
            );
          }
        }

        if ((targetStatus === 'cancelled' || targetStatus === 'reversed') && existing.client_id) {
          db.prepare("UPDATE client_transactions SET status = ? WHERE reference_type = 'receipt' AND reference_id = ?").run(
            targetStatus,
            existing.id
          );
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
            `عكس / إلغاء سند القبض ${existing.receipt_number}: ${reason}`,
            existing.amount,
            existing.currency,
            req.authUser!.profileId,
            now
          );
        }
      } else {
        // Payment Voucher: approving alone NEVER posts actual paid expense!
        db.prepare(
          `UPDATE disbursement_vouchers SET
            status = ?,
            approved_by = ?,
            approved_by_name = ?,
            approved_at = ?,
            paid_by = ?,
            paid_at = ?,
            cancel_reason = ?,
            rejected_reason = ?,
            updated_at = ?
           WHERE id = ?`
        ).run(
          targetStatus,
          ['approved', 'issued', 'paid'].includes(targetStatus) ? existing.approved_by || req.authUser!.profileId : existing.approved_by,
          ['approved', 'issued', 'paid'].includes(targetStatus) ? existing.approved_by_name || req.authUser!.fullName : existing.approved_by_name,
          ['approved', 'issued', 'paid'].includes(targetStatus) ? existing.approved_at || now : existing.approved_at,
          targetStatus === 'paid' ? req.authUser!.profileId : existing.paid_by,
          targetStatus === 'paid' ? now : existing.paid_at,
          ['cancelled', 'reversed'].includes(targetStatus) ? reason : existing.cancel_reason,
          targetStatus === 'rejected' ? reason : existing.rejected_reason,
          now,
          existing.id
        );

        // Post to expense_transactions ONLY on actual 'paid' status!
        if (targetStatus === 'paid') {
          const cat = db.prepare('SELECT code FROM expense_categories WHERE id = ?').get(existing.expense_category_id) as
            | { code?: string }
            | undefined;
          const catCode = cat?.code || 'office';
          const bucket = resolveAccountingBucket(catCode);

          const existsExp = db
            .prepare("SELECT id FROM expense_transactions WHERE disbursement_id = ? AND entry_type = 'disbursement_paid'")
            .get(existing.id);
          if (!existsExp) {
            db.prepare(
              `INSERT INTO expense_transactions (
                id, disbursement_id, voucher_number, accounting_bucket, category_code, expense_nature,
                cost_center_id, client_id, case_id, entry_type, transaction_date, amount, currency, description, posted_by, created_at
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
              now.slice(0, 10),
              existing.amount,
              existing.currency,
              `${existing.expense_type} — ${existing.description}`,
              req.authUser!.profileId,
              now
            );
          }

          // If linked to a client, record in client_transactions separately from firm operating expenses
          if (existing.client_id) {
            const existsCT = db
              .prepare("SELECT id FROM client_transactions WHERE reference_type = 'disbursement' AND reference_id = ?")
              .get(existing.id);
            if (!existsCT) {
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
                `${existing.expense_type} — ${existing.description} (${existing.voucher_number})`,
                existing.amount,
                existing.currency,
                req.authUser!.profileId,
                now
              );
            }
          }
        }

        if (targetStatus === 'reversed' || targetStatus === 'cancelled') {
          db.prepare(
            "INSERT INTO expense_transactions (id, disbursement_id, voucher_number, accounting_bucket, category_code, expense_nature, cost_center_id, client_id, case_id, entry_type, transaction_date, amount, currency, description, posted_by, created_at) SELECT ?, disbursement_id, voucher_number, accounting_bucket, category_code, expense_nature, cost_center_id, client_id, case_id, 'reversal', ?, amount, currency, ?, ?, ? FROM expense_transactions WHERE disbursement_id = ? AND entry_type = 'disbursement_paid' LIMIT 1"
          ).run(newId(), now.slice(0, 10), `عكس / إلغاء سند الصرف ${existing.voucher_number}: ${reason}`, req.authUser!.profileId, now, existing.id);

          if (existing.client_id) {
            db.prepare("UPDATE client_transactions SET status = ? WHERE reference_type = 'disbursement' AND reference_id = ?").run(
              targetStatus,
              existing.id
            );
          }
        }
      }

      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }

    const decisionMap: Record<string, any> = {
      pending_approval: 'submit',
      approved: 'approve',
      issued: 'issue',
      paid: 'approve',
      rejected: 'reject',
      cancelled: 'cancel',
      reversed: 'reverse',
    };

    recordDocumentApproval({
      entityType: table,
      entityId: existing.id,
      fromStatus: existing.status,
      toStatus: targetStatus,
      decision: decisionMap[targetStatus] || 'submit',
      comment: reason,
      actorProfileId: req.authUser!.profileId,
      actorUsername: req.authUser!.username,
      actorRole: req.authUser!.role,
    });
    recordDocumentAudit({
      entityType: table,
      entityId: existing.id,
      referenceNumber: refNo,
      action: `${type.toUpperCase()}_${targetStatus.toUpperCase()}`,
      actorProfileId: req.authUser!.profileId,
      actorUsername: req.authUser!.username,
      actorRole: req.authUser!.role,
      details: { fromStatus: existing.status, toStatus: targetStatus, reason, amount: existing.amount, currency: existing.currency },
    });
    recordAuditLog({
      actorProfileId: req.authUser!.profileId,
      actorUsername: req.authUser!.username,
      actorRole: req.authUser!.role,
      action: `VOUCHER_${type.toUpperCase()}_${targetStatus.toUpperCase()}`,
      entityType: table,
      entityId: existing.id,
      ipAddress: req.ip,
      outcome: 'success',
      details: { refNo, reason },
    });

    const updated =
      type === 'receipt'
        ? enrichReceipt(db.prepare('SELECT r.*, c.full_name AS client_name FROM receipts r LEFT JOIN clients c ON c.id = r.client_id WHERE r.id = ?').get(existing.id))
        : enrichPayment(
            db
              .prepare(
                `SELECT d.*, c.full_name AS client_name, ec.code AS expense_category_code, ec.name_ar AS expense_category_name, cc.name_ar AS cost_center_name
                 FROM disbursement_vouchers d
                 LEFT JOIN clients c ON c.id = d.client_id
                 LEFT JOIN expense_categories ec ON ec.id = d.expense_category_id
                 LEFT JOIN expense_centers cc ON cc.id = d.cost_center_id
                 WHERE d.id = ?`
              )
              .get(existing.id)
          );
    return res.json(updated);
  }
);

// =========================================================================
// PRIVATE ATTACHMENT / FINAL PDF ARCHIVE UPLOAD (HMAC-signed access only!)
// =========================================================================
router.post(
  '/:type/:id/attachments',
  requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'ACCOUNTANT', 'LAWYER'),
  upload.single('file'),
  async (req, res) => {
    const type = req.params.type as VoucherType;
    if (type !== 'receipt' && type !== 'payment') {
      return res.status(400).json({ error: 'نوع السند غير صالح.' });
    }
    const file = req.file;
    if (!file) return res.status(400).json({ error: 'يرجى اختيار ملف أو نسخة PDF للرفع.' });
    const table = type === 'receipt' ? 'receipts' : 'disbursement_vouchers';
    const existing = db.prepare(`SELECT id, created_by FROM ${table} WHERE id = ?`).get(req.params.id) as any;
    if (!existing) return res.status(404).json({ error: 'السند غير موجود.' });
    if (req.authUser!.role === 'LAWYER' && existing.created_by !== req.authUser!.profileId) {
      return res.status(403).json({ error: 'لا تملك صلاحية إرفاق ملفات لهذا السند.' });
    }

    const kind = ['supporting', 'gov_receipt', 'signed_copy', 'export_pdf'].includes(req.body?.attachment_kind)
      ? req.body.attachment_kind
      : file.mimetype === 'application/pdf'
      ? 'export_pdf'
      : 'supporting';

    const ext = path.extname(file.originalname).toLowerCase();
    const storedName = `${Date.now()}-${crypto.randomUUID()}${ext}`;
    const targetPath = path.resolve(PRIVATE_DOC_UPLOAD_DIR, storedName);
    if (!targetPath.startsWith(PRIVATE_DOC_UPLOAD_DIR + path.sep)) {
      return res.status(400).json({ error: 'مسار غير صالح.' });
    }
    fs.writeFileSync(targetPath, file.buffer);

    const supabase = getSupabaseAdmin();
    if (supabase) {
      await supabase.storage
        .from('private-legal-documents')
        .upload(`vouchers/${type}/${storedName}`, file.buffer, { contentType: file.mimetype, upsert: false })
        .catch(() => {});
    }

    const id = newId();
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO document_attachments (id, entity_type, entity_id, attachment_kind, storage_bucket, storage_path, original_name, mime_type, size_bytes, uploaded_by, created_at)
       VALUES (?, ?, ?, ?, 'private-legal-documents', ?, ?, ?, ?, ?, ?)`
    ).run(id, table, existing.id, kind, storedName, sanitizeText(file.originalname, 200), file.mimetype, file.size, req.authUser!.profileId, now);

    if (kind === 'export_pdf') {
      db.prepare(`UPDATE ${table} SET pdf_attachment_id = ? WHERE id = ?`).run(id, existing.id);
    }

    recordDocumentAudit({
      entityType: table,
      entityId: existing.id,
      action: kind === 'export_pdf' ? 'VOUCHER_PDF_ARCHIVED' : 'VOUCHER_ATTACHMENT_UPLOADED',
      actorProfileId: req.authUser!.profileId,
      actorUsername: req.authUser!.username,
      actorRole: req.authUser!.role,
      details: { fileName: file.originalname, kind, size: file.size },
    });

    res.status(201).json(
      mapSignedAttachment({
        id,
        attachment_kind: kind,
        original_name: sanitizeText(file.originalname, 200),
        mime_type: file.mimetype,
        size_bytes: file.size,
        created_at: now,
      })
    );
  }
);

export default router;

import { Router } from 'express';
import { db } from '../db/database';
import { recordDocumentAudit } from '../db/documentsDb';
import {
  getDisbursementItemReport,
  getDisbursementTable,
  upsertDisbursementTable,
} from '../db/disbursementTableDb';
import { requireAuth, requireRoles, sanitizeText } from '../security/middleware';
import type { DisbursementTableRowInput, DisbursementTableSettings } from '../../src/lib/disbursementTable';

const router = Router();

router.use(requireAuth);

// Item-level aggregated reporting (MUST be declared before /:documentId)
router.get('/reports/by-item', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ACCOUNTANT'), (req, res) => {
  const report = getDisbursementItemReport({
    currency: typeof req.query.currency === 'string' ? req.query.currency : undefined,
    fromDate: typeof req.query.fromDate === 'string' ? sanitizeText(req.query.fromDate, 20) : undefined,
    toDate: typeof req.query.toDate === 'string' ? sanitizeText(req.query.toDate, 20) : undefined,
    search: typeof req.query.q === 'string' ? sanitizeText(req.query.q, 100) : undefined,
  });
  res.json({ items: report });
});

// Fetch structured normalized disbursement table for a legal document
router.get('/:documentId', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'ACCOUNTANT', 'LAWYER'), (req, res) => {
  const doc = db
    .prepare('SELECT id, status, category FROM legal_documents WHERE id = ? AND deleted_at IS NULL')
    .get(req.params.documentId) as { id: string; status: string; category: string } | undefined;
  if (!doc) {
    return res.status(404).json({ error: 'المستند غير موجود.' });
  }
  const table = getDisbursementTable(doc.id);
  return res.json(table);
});

// Save/update structured rows & settings (server strictly ignores browser totals & recalculates!)
router.put('/:documentId', requireRoles('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'ACCOUNTANT', 'LAWYER'), (req, res) => {
  const doc = db
    .prepare('SELECT id, status, category, document_number FROM legal_documents WHERE id = ? AND deleted_at IS NULL')
    .get(req.params.documentId) as { id: string; status: string; category: string; document_number: string | null } | undefined;
  if (!doc) {
    return res.status(404).json({ error: 'المستند غير موجود.' });
  }

  if (['approved', 'issued', 'archived', 'cancelled'].includes(doc.status)) {
    return res.status(409).json({ error: 'لا يمكن تعديل جدول صرف لمستند معتمد أو صادر أو مؤرشف أو ملغي.' });
  }

  const rawRows = Array.isArray(req.body?.rows) ? req.body.rows : [];
  if (rawRows.length > 500) {
    return res.status(400).json({ error: 'الحد الأقصى لعدد البنود في جدول الصرف الواحد هو 500 بند.' });
  }

  const sanitizedRows: DisbursementTableRowInput[] = rawRows.map((r: any, idx: number) => ({
    id: typeof r?.id === 'string' && r.id.trim() ? sanitizeText(r.id, 80) : `srv-row-${idx + 1}`,
    itemName: sanitizeText(String(r?.itemName ?? r?.item_name ?? ''), 240),
    description: sanitizeText(String(r?.description ?? ''), 1200),
    useQuantity: r?.useQuantity !== false && r?.use_quantity !== 0 && r?.use_quantity !== false,
    quantity: r?.quantity ?? 1,
    unitPrice: r?.unitPrice ?? r?.unit_price ?? 0,
  }));

  const rawSettings = req.body?.settings && typeof req.body.settings === 'object' ? req.body.settings : {};
  const settings: Partial<DisbursementTableSettings> = {
    tableTitle: sanitizeText(String(rawSettings.tableTitle ?? rawSettings.table_title ?? ''), 220),
    currency: rawSettings.currency === 'USD' ? 'USD' : 'IQD',
    showQuantity: rawSettings.showQuantity !== false,
    showUnitPrice: rawSettings.showUnitPrice !== false,
    showDetails: rawSettings.showDetails !== false,
    showLineTotal: rawSettings.showLineTotal !== false,
    showAmountInWords: rawSettings.showAmountInWords !== false,
    discountAmount: rawSettings.discountAmount ?? rawSettings.discount_amount ?? 0,
    additionalCharges: rawSettings.additionalCharges ?? rawSettings.additional_charges ?? 0,
    notes: sanitizeText(String(rawSettings.notes ?? ''), 2000),
  };

  const result = upsertDisbursementTable({
    documentId: doc.id,
    rows: sanitizedRows,
    settings,
    actorProfileId: req.authUser!.profileId,
  });

  if (!result.ok) {
    return res.status(400).json({
      error: result.issues[0]?.messageAr || 'بيانات جدول الصرف غير صالحة.',
      issues: result.issues,
    });
  }

  recordDocumentAudit({
    entityType: 'disbursement_tables',
    entityId: doc.id,
    referenceNumber: doc.document_number,
    action: 'DISBURSEMENT_TABLE_SAVED',
    actorProfileId: req.authUser!.profileId,
    actorUsername: req.authUser!.username,
    actorRole: req.authUser!.role,
    details: {
      rowCount: result.record.computed.validRowCount,
      currency: result.record.computed.currency,
      subtotal: result.record.computed.subtotal,
      discountAmount: result.record.computed.discountAmount,
      additionalCharges: result.record.computed.additionalCharges,
      finalTotal: result.record.computed.finalTotal,
    },
  });

  return res.json(result.record);
});

export default router;

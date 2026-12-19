import { db, newId } from './database';
import {
  DEFAULT_DISBURSEMENT_TABLE_SETTINGS,
  DEFAULT_DISBURSEMENT_TABLE_TITLE,
  computeDisbursementTable,
  validateDisbursementTable,
  type DisbursementTableRowInput,
  type DisbursementTableSettings,
  type DisbursementTableValidationIssue,
} from '../../src/lib/disbursementTable';
import type { CurrencyCode } from '../../src/lib/documents';

export function initDisbursementTablesDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS disbursement_tables (
      id TEXT PRIMARY KEY,
      document_id TEXT NOT NULL UNIQUE,
      table_title TEXT NOT NULL,
      currency TEXT NOT NULL DEFAULT 'IQD' CHECK (currency IN ('IQD', 'USD')),
      subtotal REAL NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
      discount_amount REAL NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
      additional_charges REAL NOT NULL DEFAULT 0 CHECK (additional_charges >= 0),
      final_total REAL NOT NULL DEFAULT 0 CHECK (final_total >= 0),
      notes TEXT,
      settings_json TEXT NOT NULL,
      updated_by TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (document_id) REFERENCES legal_documents(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS disbursement_table_items (
      id TEXT PRIMARY KEY,
      document_id TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      item_name TEXT NOT NULL,
      description TEXT,
      use_quantity INTEGER NOT NULL DEFAULT 1,
      quantity REAL NOT NULL DEFAULT 1 CHECK (quantity >= 0),
      unit_price REAL NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
      line_total REAL NOT NULL DEFAULT 0 CHECK (line_total >= 0),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (document_id) REFERENCES legal_documents(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_disb_tables_doc_id ON disbursement_tables(document_id);
    CREATE INDEX IF NOT EXISTS idx_disb_table_items_doc_sort ON disbursement_table_items(document_id, sort_order);
    CREATE INDEX IF NOT EXISTS idx_disb_table_items_name ON disbursement_table_items(item_name);
  `);
}

function parseSettings(raw: unknown): Partial<DisbursementTableSettings> {
  if (typeof raw !== 'string') return {};
  try {
    return JSON.parse(raw) as Partial<DisbursementTableSettings>;
  } catch {
    return {};
  }
}

export interface StoredDisbursementTableRecord {
  documentId: string;
  exists: boolean;
  settings: DisbursementTableSettings;
  rows: DisbursementTableRowInput[];
  computed: ReturnType<typeof computeDisbursementTable>;
  updatedAt: string | null;
}

export function getDisbursementTable(documentId: string): StoredDisbursementTableRecord {
  const meta = db
    .prepare('SELECT * FROM disbursement_tables WHERE document_id = ?')
    .get(documentId) as any;

  const itemRows = db
    .prepare('SELECT * FROM disbursement_table_items WHERE document_id = ? ORDER BY sort_order ASC, created_at ASC')
    .all(documentId) as any[];

  const savedSettings = meta ? parseSettings(meta.settings_json) : {};
  const settings: DisbursementTableSettings = {
    tableTitle: meta?.table_title || savedSettings.tableTitle || DEFAULT_DISBURSEMENT_TABLE_TITLE,
    currency: (meta?.currency === 'USD' ? 'USD' : 'IQD') as CurrencyCode,
    showQuantity: savedSettings.showQuantity !== false,
    showUnitPrice: savedSettings.showUnitPrice !== false,
    showDetails: savedSettings.showDetails !== false,
    showLineTotal: savedSettings.showLineTotal !== false,
    showAmountInWords: savedSettings.showAmountInWords !== false,
    discountAmount: meta?.discount_amount ?? 0,
    additionalCharges: meta?.additional_charges ?? 0,
    notes: meta?.notes || '',
  };

  const rows: DisbursementTableRowInput[] = itemRows.map((r) => ({
    id: r.id,
    itemName: r.item_name || '',
    description: r.description || '',
    useQuantity: r.use_quantity !== 0,
    quantity: r.quantity ?? 1,
    unitPrice: r.unit_price ?? 0,
  }));

  const computed = computeDisbursementTable(rows, settings);

  return {
    documentId,
    exists: Boolean(meta),
    settings,
    rows,
    computed,
    updatedAt: meta?.updated_at || null,
  };
}

export function upsertDisbursementTable(params: {
  documentId: string;
  rows: DisbursementTableRowInput[];
  settings: Partial<DisbursementTableSettings>;
  actorProfileId: string;
}):
  | { ok: true; record: StoredDisbursementTableRecord }
  | { ok: false; issues: DisbursementTableValidationIssue[] } {
  const { documentId, actorProfileId } = params;
  const currency: CurrencyCode = params.settings.currency === 'USD' ? 'USD' : 'IQD';
  const mergedSettings: DisbursementTableSettings = {
    tableTitle: String(params.settings.tableTitle || DEFAULT_DISBURSEMENT_TABLE_TITLE).trim().slice(0, 220) || DEFAULT_DISBURSEMENT_TABLE_TITLE,
    currency,
    showQuantity: params.settings.showQuantity !== false,
    showUnitPrice: params.settings.showUnitPrice !== false,
    showDetails: params.settings.showDetails !== false,
    showLineTotal: params.settings.showLineTotal !== false,
    showAmountInWords: params.settings.showAmountInWords !== false,
    discountAmount: params.settings.discountAmount ?? 0,
    additionalCharges: params.settings.additionalCharges ?? 0,
    notes: String(params.settings.notes ?? '').trim().slice(0, 2000),
  };

  // Validate strictly on the server — NEVER trust browser-submitted totals
  const issues = validateDisbursementTable(params.rows, mergedSettings, { requireNonEmpty: false });
  if (issues.length > 0) {
    return { ok: false, issues };
  }

  // Filter completely blank rows before saving normalized records
  const meaningfulRows = params.rows.filter((r) => {
    const hasName = String(r.itemName ?? '').trim().length > 0;
    const hasDesc = String(r.description ?? '').trim().length > 0;
    const hasPrice = String(r.unitPrice ?? '').trim() !== '' && Number(String(r.unitPrice).replace(/,/g, '')) !== 0;
    return hasName || hasDesc || hasPrice;
  });

  // Authoritative server-side decimal-safe recalculation
  const computed = computeDisbursementTable(meaningfulRows, mergedSettings);
  const now = new Date().toISOString();

  const visibilitySettings = {
    showQuantity: mergedSettings.showQuantity,
    showUnitPrice: mergedSettings.showUnitPrice,
    showDetails: mergedSettings.showDetails,
    showLineTotal: mergedSettings.showLineTotal,
    showAmountInWords: mergedSettings.showAmountInWords,
  };

  db.exec('BEGIN IMMEDIATE;');
  try {
    const existingMeta = db
      .prepare('SELECT id FROM disbursement_tables WHERE document_id = ?')
      .get(documentId) as { id: string } | undefined;

    if (existingMeta) {
      db.prepare(
        `UPDATE disbursement_tables SET
          table_title = ?, currency = ?, subtotal = ?, discount_amount = ?,
          additional_charges = ?, final_total = ?, notes = ?, settings_json = ?,
          updated_by = ?, updated_at = ?
         WHERE document_id = ?`
      ).run(
        mergedSettings.tableTitle,
        currency,
        computed.subtotal,
        computed.discountAmount,
        computed.additionalCharges,
        computed.finalTotal,
        mergedSettings.notes || null,
        JSON.stringify(visibilitySettings),
        actorProfileId,
        now,
        documentId
      );
    } else {
      db.prepare(
        `INSERT INTO disbursement_tables (
          id, document_id, table_title, currency, subtotal, discount_amount,
          additional_charges, final_total, notes, settings_json, updated_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        newId(),
        documentId,
        mergedSettings.tableTitle,
        currency,
        computed.subtotal,
        computed.discountAmount,
        computed.additionalCharges,
        computed.finalTotal,
        mergedSettings.notes || null,
        JSON.stringify(visibilitySettings),
        actorProfileId,
        now,
        now
      );
    }

    db.prepare('DELETE FROM disbursement_table_items WHERE document_id = ?').run(documentId);

    const ins = db.prepare(
      `INSERT INTO disbursement_table_items (
        id, document_id, sort_order, item_name, description, use_quantity,
        quantity, unit_price, line_total, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    computed.rows.forEach((row, idx) => {
      ins.run(
        newId(),
        documentId,
        idx,
        row.itemName,
        row.description || null,
        row.useQuantity ? 1 : 0,
        row.quantity,
        row.unitPrice,
        row.lineTotal,
        now,
        now
      );
    });

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  return {
    ok: true,
    record: getDisbursementTable(documentId),
  };
}

export function getDisbursementItemReport(filters: {
  currency?: string;
  fromDate?: string;
  toDate?: string;
  search?: string;
}) {
  const where: string[] = ['d.deleted_at IS NULL'];
  const params: any[] = [];

  if (filters.currency === 'IQD' || filters.currency === 'USD') {
    where.push('t.currency = ?');
    params.push(filters.currency);
  }
  if (filters.fromDate) {
    where.push('d.document_date >= ?');
    params.push(filters.fromDate);
  }
  if (filters.toDate) {
    where.push('d.document_date <= ?');
    params.push(filters.toDate);
  }
  if (filters.search && filters.search.trim()) {
    const like = `%${filters.search.trim()}%`;
    where.push('(i.item_name LIKE ? OR i.description LIKE ?)');
    params.push(like, like);
  }

  const rows = db
    .prepare(
      `SELECT
        i.item_name,
        t.currency,
        COUNT(*) AS occurrences,
        SUM(i.quantity) AS total_quantity,
        SUM(i.line_total) AS total_amount,
        MAX(d.document_date) AS last_date
       FROM disbursement_table_items i
       JOIN disbursement_tables t ON t.document_id = i.document_id
       JOIN legal_documents d ON d.id = i.document_id
       WHERE ${where.join(' AND ')}
       GROUP BY i.item_name, t.currency
       ORDER BY total_amount DESC
       LIMIT 200`
    )
    .all(...params);

  return rows;
}

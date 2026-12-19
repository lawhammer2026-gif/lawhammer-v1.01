import { db, newId } from './database';
import type { ComputedDisbursementRow } from '../../src/lib/disbursementTable';
import type { VoucherType } from '../../src/lib/vouchers';

function tableHasColumn(table: string, col: string): boolean {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  return cols.some((c) => c.name === col);
}

/**
 * Safely upgrades receipts table so:
 * - client_id is nullable (supports ad-hoc "استلمنا من" payers)
 * - status includes 'pending_approval' & 'approved'
 * - extra structured fields exist (payer_*, request_reference, notes, line-item totals, pdf_attachment_id)
 * Preserves 100% of existing rows!
 */
function upgradeReceiptsTable(): void {
  const row = db
    .prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='receipts'")
    .get() as { sql?: string } | undefined;
  if (!row?.sql) return;

  const needsRebuild =
    row.sql.includes('client_id TEXT NOT NULL') ||
    !row.sql.includes("'pending_approval'") ||
    !row.sql.includes("'approved'") ||
    !tableHasColumn('receipts', 'payer_name');

  if (!needsRebuild) return;

  db.exec('PRAGMA foreign_keys = OFF;');
  db.exec('BEGIN IMMEDIATE;');
  try {
    db.exec(`
      CREATE TABLE receipts_v3 (
        id TEXT PRIMARY KEY,
        receipt_number TEXT NOT NULL UNIQUE,
        issue_date TEXT NOT NULL,
        client_id TEXT REFERENCES clients(id) ON DELETE SET NULL,
        contract_id TEXT REFERENCES client_contracts(id) ON DELETE SET NULL,
        case_id TEXT REFERENCES legal_cases(id) ON DELETE SET NULL,
        request_reference TEXT,
        payer_name TEXT,
        payer_type TEXT CHECK(payer_type IN ('company','office','individual','organization')),
        payer_phone TEXT,
        fund_bucket TEXT NOT NULL DEFAULT 'firm_fee' CHECK(fund_bucket IN ('firm_fee','client_trust_fund')),
        amount REAL NOT NULL CHECK(amount > 0),
        currency TEXT NOT NULL DEFAULT 'IQD' CHECK(currency IN ('IQD','USD')),
        has_line_items INTEGER NOT NULL DEFAULT 0,
        subtotal REAL,
        discount_amount REAL NOT NULL DEFAULT 0,
        additional_charges REAL NOT NULL DEFAULT 0,
        amount_words_ar TEXT NOT NULL,
        amount_words_en TEXT NOT NULL,
        payment_method TEXT NOT NULL CHECK(payment_method IN ('cash','bank_transfer','cheque','electronic','other')),
        payment_account TEXT,
        receipt_reason TEXT NOT NULL,
        description TEXT,
        period_label TEXT,
        notes TEXT,
        previous_balance REAL NOT NULL DEFAULT 0,
        remaining_balance REAL NOT NULL DEFAULT 0,
        received_by_name TEXT NOT NULL,
        accountant_name TEXT,
        pdf_attachment_id TEXT,
        language TEXT NOT NULL DEFAULT 'ar' CHECK(language IN ('ar','en')),
        status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','pending_approval','reviewed','approved','issued','reversed','cancelled')),
        reversal_reason TEXT,
        reversed_by TEXT,
        reversed_at TEXT,
        approved_by TEXT,
        approved_at TEXT,
        use_letterhead INTEGER NOT NULL DEFAULT 1,
        created_by TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      INSERT INTO receipts_v3 (
        id, receipt_number, issue_date, client_id, contract_id, case_id, fund_bucket,
        amount, currency, amount_words_ar, amount_words_en, payment_method,
        receipt_reason, description, period_label, previous_balance, remaining_balance,
        received_by_name, accountant_name, language, status, reversal_reason, reversed_by,
        reversed_at, approved_by, approved_at, use_letterhead, created_by, created_at, updated_at
      )
      SELECT
        id, receipt_number, issue_date, client_id, contract_id, case_id, fund_bucket,
        amount, currency, amount_words_ar, amount_words_en, payment_method,
        receipt_reason, description, period_label, previous_balance, remaining_balance,
        received_by_name, accountant_name, language, status, reversal_reason, reversed_by,
        reversed_at, approved_by, approved_at, use_letterhead, created_by, created_at, updated_at
      FROM receipts;

      DROP TABLE receipts;
      ALTER TABLE receipts_v3 RENAME TO receipts;
      CREATE INDEX IF NOT EXISTS idx_receipts_status_date ON receipts(status, issue_date);
      CREATE INDEX IF NOT EXISTS idx_receipts_client ON receipts(client_id);
    `);
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  } finally {
    db.exec('PRAGMA foreign_keys = ON;');
  }
}

/**
 * Safely upgrades disbursement_vouchers status CHECK to include 'issued'
 * and adds optional beneficiary_type, request_reference, line-item totals & pdf_attachment_id.
 */
function upgradeDisbursementVouchersForGenerator(): void {
  const row = db
    .prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='disbursement_vouchers'")
    .get() as { sql?: string } | undefined;
  if (!row?.sql) return;

  const needsRebuild =
    !row.sql.includes("'issued'") ||
    !tableHasColumn('disbursement_vouchers', 'beneficiary_type');

  if (!needsRebuild) return;

  db.exec('PRAGMA foreign_keys = OFF;');
  db.exec('BEGIN IMMEDIATE;');
  try {
    db.exec(`
      CREATE TABLE disbursement_vouchers_v3 (
        id TEXT PRIMARY KEY,
        voucher_number TEXT NOT NULL UNIQUE,
        disbursement_date TEXT NOT NULL,
        client_id TEXT REFERENCES clients(id) ON DELETE SET NULL,
        contract_id TEXT REFERENCES client_contracts(id) ON DELETE SET NULL,
        case_id TEXT REFERENCES legal_cases(id) ON DELETE SET NULL,
        request_reference TEXT,
        expense_category_id TEXT REFERENCES expense_categories(id) ON DELETE SET NULL,
        expense_type_id TEXT REFERENCES expense_types(id) ON DELETE SET NULL,
        cost_center_id TEXT REFERENCES expense_centers(id) ON DELETE SET NULL,
        expense_nature TEXT NOT NULL DEFAULT 'variable' CHECK(expense_nature IN ('fixed','variable')),
        beneficiary_type TEXT CHECK(beneficiary_type IN ('company','office','individual','organization')),
        beneficiary_entity TEXT,
        beneficiary_name TEXT NOT NULL,
        beneficiary_phone TEXT,
        government_entity TEXT,
        expense_type TEXT NOT NULL,
        description TEXT NOT NULL,
        amount REAL NOT NULL CHECK(amount > 0),
        currency TEXT NOT NULL DEFAULT 'IQD' CHECK(currency IN ('IQD','USD')),
        has_line_items INTEGER NOT NULL DEFAULT 0,
        subtotal REAL,
        discount_amount REAL NOT NULL DEFAULT 0,
        additional_charges REAL NOT NULL DEFAULT 0,
        amount_words_ar TEXT NOT NULL,
        amount_words_en TEXT NOT NULL,
        payment_method TEXT NOT NULL CHECK(payment_method IN ('cash','bank_transfer','cheque','electronic','other')),
        payment_account TEXT,
        invoice_number TEXT,
        executed_by_name TEXT NOT NULL,
        approved_by_name TEXT,
        internal_notes TEXT,
        visible_to_client INTEGER NOT NULL DEFAULT 1,
        is_internal_voucher_notice INTEGER NOT NULL DEFAULT 1,
        gov_receipt_attachment_id TEXT,
        pdf_attachment_id TEXT,
        recurring_expense_id TEXT REFERENCES recurring_expenses(id) ON DELETE SET NULL,
        idempotency_key TEXT UNIQUE,
        language TEXT NOT NULL DEFAULT 'ar' CHECK(language IN ('ar','en')),
        status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','pending_approval','reviewed','approved','issued','paid','rejected','reversed','cancelled')),
        rejected_reason TEXT,
        cancel_reason TEXT,
        approved_by TEXT,
        approved_at TEXT,
        paid_by TEXT,
        paid_at TEXT,
        reversed_from_id TEXT REFERENCES disbursement_vouchers(id) ON DELETE SET NULL,
        use_letterhead INTEGER NOT NULL DEFAULT 1,
        created_by TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      INSERT INTO disbursement_vouchers_v3 (
        id, voucher_number, disbursement_date, client_id, contract_id, case_id,
        expense_category_id, expense_type_id, cost_center_id, expense_nature,
        beneficiary_entity, beneficiary_name, beneficiary_phone, government_entity,
        expense_type, description, amount, currency, amount_words_ar, amount_words_en,
        payment_method, payment_account, invoice_number, executed_by_name, approved_by_name,
        internal_notes, visible_to_client, is_internal_voucher_notice, gov_receipt_attachment_id,
        recurring_expense_id, idempotency_key, language, status, rejected_reason, cancel_reason,
        approved_by, approved_at, paid_by, paid_at, reversed_from_id, use_letterhead,
        created_by, created_at, updated_at
      )
      SELECT
        id, voucher_number, disbursement_date, client_id, contract_id, case_id,
        expense_category_id, expense_type_id, cost_center_id, expense_nature,
        beneficiary_entity, beneficiary_name, beneficiary_phone, government_entity,
        expense_type, description, amount, currency, amount_words_ar, amount_words_en,
        payment_method, payment_account, invoice_number, executed_by_name, approved_by_name,
        internal_notes, visible_to_client, is_internal_voucher_notice, gov_receipt_attachment_id,
        recurring_expense_id, idempotency_key, language, status, rejected_reason, cancel_reason,
        approved_by, approved_at, paid_by, paid_at, reversed_from_id, use_letterhead,
        created_by, created_at, updated_at
      FROM disbursement_vouchers;

      DROP TABLE disbursement_vouchers;
      ALTER TABLE disbursement_vouchers_v3 RENAME TO disbursement_vouchers;
      CREATE INDEX IF NOT EXISTS idx_disb_cat_status ON disbursement_vouchers(expense_category_id, status, disbursement_date);
      CREATE INDEX IF NOT EXISTS idx_disb_client ON disbursement_vouchers(client_id);
      CREATE INDEX IF NOT EXISTS idx_disb_case ON disbursement_vouchers(case_id);
    `);
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  } finally {
    db.exec('PRAGMA foreign_keys = ON;');
  }
}

export function initVouchersDatabase(): void {
  upgradeReceiptsTable();
  upgradeDisbursementVouchersForGenerator();

  db.exec(`
    CREATE TABLE IF NOT EXISTS voucher_line_items (
      id TEXT PRIMARY KEY,
      voucher_type TEXT NOT NULL CHECK(voucher_type IN ('receipt','payment')),
      voucher_id TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      item_name TEXT NOT NULL,
      description TEXT,
      use_quantity INTEGER NOT NULL DEFAULT 1,
      quantity REAL NOT NULL DEFAULT 1 CHECK(quantity >= 0),
      unit_price REAL NOT NULL DEFAULT 0 CHECK(unit_price >= 0),
      line_total REAL NOT NULL DEFAULT 0 CHECK(line_total >= 0),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_voucher_items_lookup ON voucher_line_items(voucher_type, voucher_id, sort_order);
  `);
}

export function getVoucherLineItems(voucherType: VoucherType, voucherId: string) {
  return (
    db
      .prepare(
        `SELECT * FROM voucher_line_items
         WHERE voucher_type = ? AND voucher_id = ?
         ORDER BY sort_order ASC, created_at ASC`
      )
      .all(voucherType, voucherId) as any[]
  ).map((r) => ({
    id: r.id,
    itemName: r.item_name || '',
    description: r.description || '',
    useQuantity: r.use_quantity !== 0,
    quantity: r.quantity ?? 1,
    unitPrice: r.unit_price ?? 0,
    lineTotal: r.line_total ?? 0,
  }));
}

export function replaceVoucherLineItems(
  voucherType: VoucherType,
  voucherId: string,
  rows: ComputedDisbursementRow[]
): void {
  const now = new Date().toISOString();
  db.prepare('DELETE FROM voucher_line_items WHERE voucher_type = ? AND voucher_id = ?').run(
    voucherType,
    voucherId
  );
  if (rows.length === 0) return;

  const ins = db.prepare(
    `INSERT INTO voucher_line_items (
      id, voucher_type, voucher_id, sort_order, item_name, description,
      use_quantity, quantity, unit_price, line_total, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  rows.forEach((row, idx) => {
    ins.run(
      newId(),
      voucherType,
      voucherId,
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
}

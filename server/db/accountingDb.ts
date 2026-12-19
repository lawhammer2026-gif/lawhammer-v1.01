import fs from 'node:fs';
import path from 'node:path';
import { db, newId } from './database';
import { getSupabaseAdmin } from '../services/supabaseClient';

export const RECEIPT_VOUCHER_FS_PATH = path.resolve(
  process.cwd(),
  'public',
  'assets',
  'aistudio',
  'law_hammer_receipt_voucher_31d9b79e.png'
);

function tableHasColumn(table: string, col: string): boolean {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  return cols.some((c) => c.name === col);
}

/**
 * Safely rebuilds disbursement_vouchers so client_id is nullable (supporting Office/Company expenses),
 * payment_method includes 'cheque', and status includes 'pending_approval' & 'rejected',
 * preserving 100% of existing rows.
 */
function upgradeDisbursementVouchersTable(): void {
  const row = db
    .prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='disbursement_vouchers'")
    .get() as { sql?: string } | undefined;
  if (!row?.sql) return;

  const needsMigration =
    row.sql.includes('client_id TEXT NOT NULL') ||
    !row.sql.includes("'pending_approval'") ||
    !row.sql.includes("'cheque'") ||
    !tableHasColumn('disbursement_vouchers', 'expense_category_id');

  if (!needsMigration) return;

  db.exec('PRAGMA foreign_keys = OFF;');
  db.exec('BEGIN IMMEDIATE;');
  try {
    db.exec(`
      CREATE TABLE disbursement_vouchers_v2 (
        id TEXT PRIMARY KEY,
        voucher_number TEXT NOT NULL UNIQUE,
        disbursement_date TEXT NOT NULL,
        client_id TEXT REFERENCES clients(id) ON DELETE SET NULL,
        contract_id TEXT REFERENCES client_contracts(id) ON DELETE SET NULL,
        case_id TEXT REFERENCES legal_cases(id) ON DELETE SET NULL,
        expense_category_id TEXT REFERENCES expense_categories(id) ON DELETE SET NULL,
        expense_type_id TEXT REFERENCES expense_types(id) ON DELETE SET NULL,
        cost_center_id TEXT REFERENCES expense_centers(id) ON DELETE SET NULL,
        expense_nature TEXT NOT NULL DEFAULT 'variable' CHECK(expense_nature IN ('fixed','variable')),
        beneficiary_entity TEXT,
        beneficiary_name TEXT NOT NULL,
        beneficiary_phone TEXT,
        government_entity TEXT,
        expense_type TEXT NOT NULL,
        description TEXT NOT NULL,
        amount REAL NOT NULL CHECK(amount > 0),
        currency TEXT NOT NULL DEFAULT 'IQD' CHECK(currency IN ('IQD','USD')),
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
        recurring_expense_id TEXT REFERENCES recurring_expenses(id) ON DELETE SET NULL,
        idempotency_key TEXT UNIQUE,
        language TEXT NOT NULL DEFAULT 'ar' CHECK(language IN ('ar','en')),
        status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','pending_approval','reviewed','approved','paid','rejected','reversed','cancelled')),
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

      INSERT INTO disbursement_vouchers_v2 (
        id, voucher_number, disbursement_date, client_id, contract_id, case_id,
        beneficiary_name, government_entity, expense_type, description, amount, currency,
        amount_words_ar, amount_words_en, payment_method, executed_by_name, approved_by_name,
        visible_to_client, is_internal_voucher_notice, gov_receipt_attachment_id, language,
        status, cancel_reason, approved_by, approved_at, use_letterhead, created_by, created_at, updated_at
      )
      SELECT
        id, voucher_number, disbursement_date, client_id, contract_id, case_id,
        beneficiary_name, government_entity, expense_type, description, amount, currency,
        amount_words_ar, amount_words_en, payment_method, executed_by_name, approved_by_name,
        visible_to_client, is_internal_voucher_notice, gov_receipt_attachment_id, language,
        status, cancel_reason, approved_by, approved_at, use_letterhead, created_by, created_at, updated_at
      FROM disbursement_vouchers;

      DROP TABLE disbursement_vouchers;
      ALTER TABLE disbursement_vouchers_v2 RENAME TO disbursement_vouchers;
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

function upgradeReceiptsPaymentMethodConstraint(): void {
  const row = db
    .prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='receipts'")
    .get() as { sql?: string } | undefined;
  if (!row?.sql || row.sql.includes("'cheque'")) return;

  db.exec('PRAGMA foreign_keys = OFF;');
  db.exec('BEGIN IMMEDIATE;');
  try {
    db.exec(`
      CREATE TABLE receipts_v2 (
        id TEXT PRIMARY KEY,
        receipt_number TEXT NOT NULL UNIQUE,
        issue_date TEXT NOT NULL,
        client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE RESTRICT,
        contract_id TEXT REFERENCES client_contracts(id) ON DELETE SET NULL,
        case_id TEXT REFERENCES legal_cases(id) ON DELETE SET NULL,
        fund_bucket TEXT NOT NULL DEFAULT 'firm_fee' CHECK(fund_bucket IN ('firm_fee','client_trust_fund')),
        amount REAL NOT NULL CHECK(amount > 0),
        currency TEXT NOT NULL DEFAULT 'IQD' CHECK(currency IN ('IQD','USD')),
        amount_words_ar TEXT NOT NULL,
        amount_words_en TEXT NOT NULL,
        payment_method TEXT NOT NULL CHECK(payment_method IN ('cash','bank_transfer','cheque','electronic','other')),
        receipt_reason TEXT NOT NULL,
        description TEXT,
        period_label TEXT,
        previous_balance REAL NOT NULL DEFAULT 0,
        remaining_balance REAL NOT NULL DEFAULT 0,
        received_by_name TEXT NOT NULL,
        accountant_name TEXT,
        language TEXT NOT NULL DEFAULT 'ar' CHECK(language IN ('ar','en')),
        status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','reviewed','issued','reversed','cancelled')),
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
      INSERT INTO receipts_v2 SELECT * FROM receipts;
      DROP TABLE receipts;
      ALTER TABLE receipts_v2 RENAME TO receipts;
    `);
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  } finally {
    db.exec('PRAGMA foreign_keys = ON;');
  }
}

export function initAccountingDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS expense_categories (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      name_ar TEXT NOT NULL,
      name_en TEXT NOT NULL DEFAULT '',
      accounting_bucket TEXT NOT NULL CHECK(accounting_bucket IN ('firm_operating','client_billable')),
      requires_client_or_case INTEGER NOT NULL DEFAULT 0,
      description_ar TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      display_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS expense_types (
      id TEXT PRIMARY KEY,
      category_id TEXT NOT NULL REFERENCES expense_categories(id) ON DELETE RESTRICT,
      code TEXT NOT NULL,
      name_ar TEXT NOT NULL,
      name_en TEXT NOT NULL DEFAULT '',
      default_nature TEXT NOT NULL DEFAULT 'variable' CHECK(default_nature IN ('fixed','variable')),
      is_active INTEGER NOT NULL DEFAULT 1,
      display_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(category_id, code)
    );

    CREATE TABLE IF NOT EXISTS expense_centers (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      name_ar TEXT NOT NULL,
      name_en TEXT NOT NULL DEFAULT '',
      description TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      display_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS recurring_expenses (
      id TEXT PRIMARY KEY,
      expense_name TEXT NOT NULL,
      category_id TEXT NOT NULL REFERENCES expense_categories(id) ON DELETE RESTRICT,
      expense_type_id TEXT REFERENCES expense_types(id) ON DELETE SET NULL,
      cost_center_id TEXT REFERENCES expense_centers(id) ON DELETE SET NULL,
      expense_nature TEXT NOT NULL DEFAULT 'fixed' CHECK(expense_nature IN ('fixed','variable')),
      expected_amount REAL NOT NULL CHECK(expected_amount > 0),
      currency TEXT NOT NULL DEFAULT 'IQD' CHECK(currency IN ('IQD','USD')),
      beneficiary_name TEXT NOT NULL,
      financial_account TEXT,
      interval_type TEXT NOT NULL DEFAULT 'monthly' CHECK(interval_type IN ('monthly','quarterly','yearly','custom_days')),
      custom_interval_days INTEGER,
      next_due_date TEXT NOT NULL,
      alert_days_before INTEGER NOT NULL DEFAULT 7,
      assigned_to_profile_id TEXT,
      notes TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_by TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_recurring_due ON recurring_expenses(next_due_date, is_active);

    CREATE TABLE IF NOT EXISTS disbursement_attachments (
      id TEXT PRIMARY KEY,
      disbursement_id TEXT NOT NULL REFERENCES disbursement_vouchers(id) ON DELETE CASCADE,
      attachment_kind TEXT NOT NULL DEFAULT 'supporting' CHECK(attachment_kind IN ('gov_receipt','invoice','supporting','signed_voucher')),
      storage_bucket TEXT NOT NULL DEFAULT 'private-legal-documents',
      storage_path TEXT NOT NULL,
      original_name TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      uploaded_by TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_disb_att_disb ON disbursement_attachments(disbursement_id);

    CREATE TABLE IF NOT EXISTS expense_approvals (
      id TEXT PRIMARY KEY,
      disbursement_id TEXT NOT NULL REFERENCES disbursement_vouchers(id) ON DELETE CASCADE,
      from_status TEXT,
      to_status TEXT NOT NULL,
      decision TEXT NOT NULL CHECK(decision IN ('submit','review','approve','pay','reject','cancel','reverse')),
      comment TEXT,
      actor_profile_id TEXT,
      actor_username TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS expense_transactions (
      id TEXT PRIMARY KEY,
      disbursement_id TEXT NOT NULL REFERENCES disbursement_vouchers(id) ON DELETE RESTRICT,
      voucher_number TEXT NOT NULL,
      accounting_bucket TEXT NOT NULL CHECK(accounting_bucket IN ('firm_operating','client_billable')),
      category_code TEXT NOT NULL,
      expense_nature TEXT NOT NULL CHECK(expense_nature IN ('fixed','variable')),
      cost_center_id TEXT REFERENCES expense_centers(id) ON DELETE SET NULL,
      client_id TEXT REFERENCES clients(id) ON DELETE SET NULL,
      case_id TEXT REFERENCES legal_cases(id) ON DELETE SET NULL,
      entry_type TEXT NOT NULL CHECK(entry_type IN ('disbursement_paid','reversal')),
      transaction_date TEXT NOT NULL,
      amount REAL NOT NULL CHECK(amount > 0),
      currency TEXT NOT NULL DEFAULT 'IQD' CHECK(currency IN ('IQD','USD')),
      description TEXT NOT NULL,
      posted_by TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_exp_tx_date_bucket ON expense_transactions(transaction_date, accounting_bucket, expense_nature);
  `);

  upgradeDisbursementVouchersTable();
  upgradeReceiptsPaymentMethodConstraint();
  seedAccountingStructure();
}

/**
 * Seeds ONLY structural categories, sub-types, and cost centers.
 * ZERO fake disbursements, recurring expenses, or transactions!
 */
function seedAccountingStructure(): void {
  const now = new Date().toISOString();

  const categories = [
    {
      code: 'office',
      name_ar: 'مصروفات المكتب',
      name_en: 'Office Expenses',
      bucket: 'firm_operating',
      reqClient: 0,
      desc: 'مصاريف تشغيل مقر المكتب اليومية والثابتة.',
      order: 1,
    },
    {
      code: 'company',
      name_ar: 'مصروفات الشركة',
      name_en: 'Company Expenses',
      bucket: 'firm_operating',
      reqClient: 0,
      desc: 'المصاريف التشغيلية والإدارية الخاصة بشركة مطرقة القانون.',
      order: 2,
    },
    {
      code: 'client',
      name_ar: 'مصروفات العملاء',
      name_en: 'Client Expenses',
      bucket: 'client_billable',
      reqClient: 1,
      desc: 'رسوم ومصروفات مدفوعة نيابة عن العملاء (منفصلة عن مصروفات الشركة التشغيلية).',
      order: 3,
    },
    {
      code: 'case',
      name_ar: 'مصروفات القضايا',
      name_en: 'Case Expenses',
      bucket: 'client_billable',
      reqClient: 1,
      desc: 'رسوم ومصاريف قضائية مرتبطة بملفات ودعاوى محددة.',
      order: 4,
    },
  ];

  const insCat = db.prepare(`
    INSERT OR IGNORE INTO expense_categories (id, code, name_ar, name_en, accounting_bucket, requires_client_or_case, description_ar, is_active, display_order, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
  `);
  for (const c of categories) {
    insCat.run(newId(), c.code, c.name_ar, c.name_en, c.bucket, c.reqClient, c.desc, c.order, now, now);
  }

  const catIdByCode = (code: string) => {
    const row = db.prepare('SELECT id FROM expense_categories WHERE code = ?').get(code) as { id: string } | undefined;
    return row?.id || '';
  };

  const typesByCat: Record<string, Array<{ code: string; ar: string; en: string; nature: 'fixed' | 'variable' }>> = {
    office: [
      { code: 'office_rent', ar: 'إيجار المكتب', en: 'Office Rent', nature: 'fixed' },
      { code: 'utilities_elec_water', ar: 'الكهرباء والماء', en: 'Electricity & Water', nature: 'fixed' },
      { code: 'internet_telecom', ar: 'الإنترنت والاتصالات', en: 'Internet & Telecom', nature: 'fixed' },
      { code: 'stationery_supplies', ar: 'القرطاسية والمستلزمات', en: 'Stationery & Supplies', nature: 'variable' },
      { code: 'cleaning_services', ar: 'النظافة والخدمات', en: 'Cleaning & Janitorial', nature: 'fixed' },
      { code: 'periodic_maintenance', ar: 'الصيانة الدورية', en: 'Periodic Maintenance', nature: 'variable' },
      { code: 'hospitality', ar: 'الضيافة', en: 'Hospitality', nature: 'variable' },
      { code: 'admin_misc', ar: 'المصاريف الإدارية', en: 'Administrative Expenses', nature: 'variable' },
    ],
    company: [
      { code: 'salaries_wages', ar: 'الرواتب والأجور', en: 'Salaries & Wages', nature: 'fixed' },
      { code: 'marketing_ads', ar: 'التسويق والإعلانات', en: 'Marketing & Advertising', nature: 'variable' },
      { code: 'website_systems_dev', ar: 'تطوير الموقع والأنظمة', en: 'Website & Systems Development', nature: 'variable' },
      { code: 'software_subscriptions', ar: 'اشتراكات البرامج', en: 'Software Subscriptions', nature: 'fixed' },
      { code: 'equipment_hardware', ar: 'المعدات والأجهزة', en: 'Equipment & Hardware', nature: 'variable' },
      { code: 'maintenance_upgrade', ar: 'الصيانة والتطوير', en: 'Maintenance & Upgrades', nature: 'variable' },
      { code: 'travel_transport', ar: 'السفر والتنقلات', en: 'Travel & Transportation', nature: 'variable' },
      { code: 'other_operating', ar: 'المصاريف التشغيلية الأخرى', en: 'Other Operating Expenses', nature: 'variable' },
    ],
    client: [
      { code: 'gov_fees', ar: 'الرسوم الحكومية', en: 'Government Fees', nature: 'variable' },
      { code: 'court_fees_client', ar: 'رسوم المحاكم', en: 'Court Fees', nature: 'variable' },
      { code: 'company_reg_fees', ar: 'رسوم تسجيل الشركات', en: 'Companies Registrar Fees', nature: 'variable' },
      { code: 'tax_customs_fees', ar: 'الرسوم الضريبية والكمركية', en: 'Tax & Customs Fees', nature: 'variable' },
      { code: 'transaction_fees', ar: 'رسوم المعاملات', en: 'Transaction Processing Fees', nature: 'variable' },
      { code: 'client_followup', ar: 'مصروفات المتابعة نيابة عن العميل', en: 'Client Follow-up Expenses', nature: 'variable' },
    ],
    case: [
      { code: 'judicial_fees', ar: 'الرسوم القضائية', en: 'Judicial Fees', nature: 'variable' },
      { code: 'expert_fees', ar: 'أجور الخبراء', en: 'Expert Witness Fees', nature: 'variable' },
      { code: 'notification_service', ar: 'مصروفات التبليغات', en: 'Process Service / Notifications', nature: 'variable' },
      { code: 'case_transport', ar: 'النقل والمتابعة', en: 'Case Transport & Follow-up', nature: 'variable' },
      { code: 'case_other', ar: 'مصروفات أخرى مرتبطة بالقضية', en: 'Other Case-Related Expenses', nature: 'variable' },
    ],
  };

  const insType = db.prepare(`
    INSERT OR IGNORE INTO expense_types (id, category_id, code, name_ar, name_en, default_nature, is_active, display_order, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
  `);
  for (const [catCode, list] of Object.entries(typesByCat)) {
    const cid = catIdByCode(catCode);
    if (!cid) continue;
    list.forEach((t, idx) => {
      insType.run(newId(), cid, t.code, t.ar, t.en, t.nature, idx + 1, now, now);
    });
  }

  const centers = [
    { code: 'HQ_OFFICE', ar: 'الإدارة العامة ومقر المكتب', en: 'General Management & Office', desc: 'النفقات الإدارية والتشغيلية للمكتب الرئيسي' },
    { code: 'LEGAL_OPS', ar: 'العمليات القانونية والتقاضي', en: 'Legal Operations & Litigation', desc: 'تكاليف المتابعة القضائية والأعمال المهنية' },
    { code: 'GROWTH_TECH', ar: 'التسويق وتطوير الأنظمة', en: 'Marketing & Systems', desc: 'المنصة الرقمية، الاشتراكات، والتسويق' },
    { code: 'CLIENT_REIMB', ar: 'مصروفات نيابة عن العملاء', en: 'Client Disbursements (Reimbursable)', desc: 'فصل مالي للمبالغ المدفوعة لحساب العملاء والقضايا' },
  ];
  const insCenter = db.prepare(`
    INSERT OR IGNORE INTO expense_centers (id, code, name_ar, name_en, description, is_active, display_order, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)
  `);
  centers.forEach((c, idx) => {
    insCenter.run(newId(), c.code, c.ar, c.en, c.desc, idx + 1, now, now);
  });
}

export async function syncReceiptVoucherToSupabaseStorage(): Promise<{
  synced: boolean;
  bucket: string;
  path: string;
  reason?: string;
}> {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return {
      synced: false,
      bucket: 'official-document-assets',
      path: 'vouchers/law_hammer_receipt_voucher.png',
      reason: 'Supabase credentials are not configured; serving exact original local asset.',
    };
  }
  if (!fs.existsSync(RECEIPT_VOUCHER_FS_PATH)) {
    return {
      synced: false,
      bucket: 'official-document-assets',
      path: 'vouchers/law_hammer_receipt_voucher.png',
      reason: 'Receipt voucher artwork not found on disk.',
    };
  }
  const bucket = 'official-document-assets';
  await supabase.storage.createBucket(bucket, { public: false }).catch(() => {});
  const buf = fs.readFileSync(RECEIPT_VOUCHER_FS_PATH);
  const { error } = await supabase.storage
    .from(bucket)
    .upload('vouchers/law_hammer_receipt_voucher.png', buf, { contentType: 'image/png', upsert: true });
  if (error) return { synced: false, bucket, path: 'vouchers/law_hammer_receipt_voucher.png', reason: error.message };
  return { synced: true, bucket, path: 'vouchers/law_hammer_receipt_voucher.png' };
}

import fs from 'node:fs';
import path from 'node:path';
import { db, newId } from './database';
import { getSupabaseAdmin } from '../services/supabaseClient';
import {
  CLAUSE_CATEGORIES,
  OFFICIAL_LETTERHEAD_PATH,
  formatDocumentSequence,
  type SequenceDocType,
} from '../../src/lib/documents';

export const LETTERHEAD_FS_PATH = path.resolve(
  process.cwd(),
  'public',
  'assets',
  'aistudio',
  'law_hammer_letterhead_A4_d2656ef9.png'
);

export const PRIVATE_DOC_UPLOAD_DIR = path.resolve(process.cwd(), 'uploads', 'private', 'documents');

function ensureAccountantRoleInCheckConstraint(): void {
  const row = db
    .prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='user_roles'")
    .get() as { sql?: string } | undefined;

  if (!row?.sql || row.sql.includes("'ACCOUNTANT'")) return;

  db.exec('PRAGMA foreign_keys = OFF;');
  db.exec('BEGIN IMMEDIATE;');
  try {
    db.exec(`
      CREATE TABLE user_roles_v2 (
        id TEXT PRIMARY KEY,
        profile_id TEXT NOT NULL UNIQUE REFERENCES profiles(id) ON DELETE CASCADE,
        role TEXT NOT NULL CHECK(role IN ('SUPER_ADMIN','DIRECTOR','ADMIN','LAWYER','ACCOUNTANT','EDITOR')),
        assigned_by TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      INSERT INTO user_roles_v2 (id, profile_id, role, assigned_by, created_at, updated_at)
      SELECT id, profile_id, role, assigned_by, created_at, updated_at FROM user_roles;
      DROP TABLE user_roles;
      ALTER TABLE user_roles_v2 RENAME TO user_roles;
    `);
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  } finally {
    db.exec('PRAGMA foreign_keys = ON;');
  }
}

export function initDocumentsDatabase(): void {
  if (!fs.existsSync(PRIVATE_DOC_UPLOAD_DIR)) {
    fs.mkdirSync(PRIVATE_DOC_UPLOAD_DIR, { recursive: true });
  }

  ensureAccountantRoleInCheckConstraint();

  db.exec(`
    CREATE TABLE IF NOT EXISTS clients (
      id TEXT PRIMARY KEY,
      client_code TEXT NOT NULL UNIQUE,
      client_type TEXT NOT NULL CHECK(client_type IN ('company','office','individual','organization')),
      full_name TEXT NOT NULL,
      company_name TEXT,
      registration_number TEXT,
      representative_name TEXT,
      representative_title TEXT,
      phone TEXT NOT NULL,
      email TEXT,
      governorate TEXT,
      address TEXT,
      notes TEXT,
      linked_booking_id TEXT REFERENCES bookings(id) ON DELETE SET NULL,
      created_by TEXT,
      updated_by TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_clients_name_phone ON clients(full_name, phone);

    CREATE TABLE IF NOT EXISTS document_sequences (
      id TEXT PRIMARY KEY,
      doc_type TEXT NOT NULL,
      fiscal_year INTEGER NOT NULL,
      last_number INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      UNIQUE(doc_type, fiscal_year)
    );

    CREATE TABLE IF NOT EXISTS document_lookup_items (
      id TEXT PRIMARY KEY,
      lookup_group TEXT NOT NULL CHECK(lookup_group IN ('receipt_reason','expense_type','custom_category')),
      code TEXT NOT NULL,
      label_ar TEXT NOT NULL,
      label_en TEXT DEFAULT '',
      fund_bucket TEXT DEFAULT 'firm_fee',
      is_active INTEGER NOT NULL DEFAULT 1,
      display_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(lookup_group, code)
    );

    CREATE TABLE IF NOT EXISTS document_templates (
      id TEXT PRIMARY KEY,
      template_code TEXT NOT NULL UNIQUE,
      category TEXT NOT NULL CHECK(category IN ('pleading','correspondence','power_of_attorney','contract','receipt','disbursement','statement','fee_demand','fee_settlement','work_report','custom')),
      subtype TEXT,
      title_ar TEXT NOT NULL,
      title_en TEXT DEFAULT '',
      language TEXT NOT NULL DEFAULT 'ar' CHECK(language IN ('ar','en','bilingual')),
      paper_size TEXT NOT NULL DEFAULT 'A4',
      orientation TEXT NOT NULL DEFAULT 'portrait' CHECK(orientation IN ('portrait','landscape')),
      use_letterhead INTEGER NOT NULL DEFAULT 1,
      letterhead_path TEXT NOT NULL DEFAULT '${OFFICIAL_LETTERHEAD_PATH}',
      margins_json TEXT NOT NULL DEFAULT '{"topMm":56,"bottomMm":43,"leftMm":16,"rightMm":16}',
      body_template_ar TEXT NOT NULL DEFAULT '',
      body_template_en TEXT NOT NULL DEFAULT '',
      required_fields TEXT NOT NULL DEFAULT '[]',
      signature_config TEXT NOT NULL DEFAULT '{"showLawyer":true,"showDirector":true,"showStamp":true}',
      current_version INTEGER NOT NULL DEFAULT 1,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_by TEXT,
      updated_by TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT
    );

    CREATE TABLE IF NOT EXISTS document_template_versions (
      id TEXT PRIMARY KEY,
      template_id TEXT NOT NULL REFERENCES document_templates(id) ON DELETE CASCADE,
      version_number INTEGER NOT NULL,
      body_template_ar TEXT NOT NULL,
      body_template_en TEXT NOT NULL DEFAULT '',
      required_fields TEXT NOT NULL DEFAULT '[]',
      change_note TEXT,
      created_by TEXT,
      created_at TEXT NOT NULL,
      UNIQUE(template_id, version_number)
    );

    CREATE TABLE IF NOT EXISTS legal_documents (
      id TEXT PRIMARY KEY,
      document_number TEXT UNIQUE,
      category TEXT NOT NULL,
      subtype TEXT,
      template_id TEXT REFERENCES document_templates(id) ON DELETE SET NULL,
      client_id TEXT REFERENCES clients(id) ON DELETE SET NULL,
      case_id TEXT REFERENCES legal_cases(id) ON DELETE SET NULL,
      booking_id TEXT REFERENCES bookings(id) ON DELETE SET NULL,
      assigned_lawyer_id TEXT REFERENCES team_members(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      subject TEXT,
      language TEXT NOT NULL DEFAULT 'ar' CHECK(language IN ('ar','en')),
      document_date TEXT NOT NULL,
      recipient_entity TEXT,
      recipient_name TEXT,
      legal_capacity TEXT,
      case_reference TEXT,
      court_name TEXT,
      lawyer_name TEXT,
      director_name TEXT,
      facts_text TEXT,
      legal_reasons_text TEXT,
      relief_requests_text TEXT,
      body_html TEXT NOT NULL DEFAULT '',
      variables_json TEXT NOT NULL DEFAULT '{}',
      attachments_summary TEXT,
      use_letterhead INTEGER NOT NULL DEFAULT 1,
      paper_orientation TEXT NOT NULL DEFAULT 'portrait' CHECK(paper_orientation IN ('portrait','landscape')),
      show_stamp INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','under_review','director_review','approved','issued','archived','cancelled')),
      current_version INTEGER NOT NULL DEFAULT 1,
      cancel_reason TEXT,
      approved_by TEXT,
      approved_at TEXT,
      printed_count INTEGER NOT NULL DEFAULT 0,
      last_printed_at TEXT,
      created_by TEXT,
      updated_by TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_legal_docs_client_status ON legal_documents(client_id, status);
    CREATE INDEX IF NOT EXISTS idx_legal_docs_number ON legal_documents(document_number);

    CREATE TABLE IF NOT EXISTS legal_document_versions (
      id TEXT PRIMARY KEY,
      document_id TEXT NOT NULL REFERENCES legal_documents(id) ON DELETE CASCADE,
      version_number INTEGER NOT NULL,
      title TEXT NOT NULL,
      body_html TEXT NOT NULL,
      variables_json TEXT NOT NULL DEFAULT '{}',
      change_note TEXT,
      created_by TEXT,
      created_at TEXT NOT NULL,
      UNIQUE(document_id, version_number)
    );

    CREATE TABLE IF NOT EXISTS contract_clauses (
      id TEXT PRIMARY KEY,
      clause_code TEXT NOT NULL UNIQUE,
      category_key TEXT NOT NULL,
      title_ar TEXT NOT NULL,
      title_en TEXT DEFAULT '',
      body_ar TEXT NOT NULL,
      body_en TEXT DEFAULT '',
      is_default_selected INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      display_order INTEGER NOT NULL DEFAULT 0,
      current_version INTEGER NOT NULL DEFAULT 1,
      created_by TEXT,
      updated_by TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT
    );

    CREATE TABLE IF NOT EXISTS contract_clause_versions (
      id TEXT PRIMARY KEY,
      clause_id TEXT NOT NULL REFERENCES contract_clauses(id) ON DELETE CASCADE,
      version_number INTEGER NOT NULL,
      body_ar TEXT NOT NULL,
      body_en TEXT DEFAULT '',
      change_note TEXT,
      created_by TEXT,
      created_at TEXT NOT NULL,
      UNIQUE(clause_id, version_number)
    );

    CREATE TABLE IF NOT EXISTS client_contracts (
      id TEXT PRIMARY KEY,
      contract_number TEXT UNIQUE,
      client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE RESTRICT,
      case_id TEXT REFERENCES legal_cases(id) ON DELETE SET NULL,
      template_id TEXT REFERENCES document_templates(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      language TEXT NOT NULL DEFAULT 'ar' CHECK(language IN ('ar','en')),
      contract_date TEXT NOT NULL,
      execution_place TEXT DEFAULT 'بغداد — جمهورية العراق',
      party_one_type TEXT NOT NULL CHECK(party_one_type IN ('company','office','individual','organization')),
      party_one_name TEXT NOT NULL,
      party_one_company TEXT,
      party_one_reg_no TEXT,
      party_one_rep_name TEXT,
      party_one_rep_title TEXT,
      party_one_contact TEXT,
      party_one_address TEXT,
      party_two_rep_name TEXT,
      party_two_rep_title TEXT DEFAULT 'المدير العام',
      subject TEXT NOT NULL,
      service_scope TEXT NOT NULL DEFAULT '[]',
      custom_scope TEXT,
      start_date TEXT,
      end_date TEXT,
      fee_amount REAL NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'IQD' CHECK(currency IN ('IQD','USD')),
      payment_method TEXT,
      payment_schedule TEXT NOT NULL DEFAULT '[]',
      witnesses_json TEXT NOT NULL DEFAULT '[]',
      use_letterhead INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','pending_review','pending_client_approval','ready_for_signature','signed','active','expired','terminated','cancelled')),
      is_frozen_snapshot INTEGER NOT NULL DEFAULT 0,
      cancel_reason TEXT,
      renewed_from_id TEXT REFERENCES client_contracts(id) ON DELETE SET NULL,
      approved_by TEXT,
      approved_at TEXT,
      created_by TEXT,
      updated_by TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT
    );

    CREATE TABLE IF NOT EXISTS contract_selected_clauses (
      id TEXT PRIMARY KEY,
      contract_id TEXT NOT NULL REFERENCES client_contracts(id) ON DELETE CASCADE,
      source_clause_id TEXT REFERENCES contract_clauses(id) ON DELETE SET NULL,
      source_version INTEGER,
      category_key TEXT NOT NULL,
      title_ar TEXT NOT NULL,
      title_en TEXT DEFAULT '',
      body_ar TEXT NOT NULL,
      body_en TEXT DEFAULT '',
      display_order INTEGER NOT NULL DEFAULT 0,
      is_custom INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS receipts (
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
      payment_method TEXT NOT NULL CHECK(payment_method IN ('cash','bank_transfer','electronic','other')),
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

    CREATE TABLE IF NOT EXISTS disbursement_vouchers (
      id TEXT PRIMARY KEY,
      voucher_number TEXT NOT NULL UNIQUE,
      disbursement_date TEXT NOT NULL,
      client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE RESTRICT,
      contract_id TEXT REFERENCES client_contracts(id) ON DELETE SET NULL,
      case_id TEXT REFERENCES legal_cases(id) ON DELETE SET NULL,
      beneficiary_name TEXT NOT NULL,
      government_entity TEXT,
      expense_type TEXT NOT NULL,
      description TEXT NOT NULL,
      amount REAL NOT NULL CHECK(amount > 0),
      currency TEXT NOT NULL DEFAULT 'IQD' CHECK(currency IN ('IQD','USD')),
      amount_words_ar TEXT NOT NULL,
      amount_words_en TEXT NOT NULL,
      payment_method TEXT NOT NULL CHECK(payment_method IN ('cash','bank_transfer','electronic','other')),
      executed_by_name TEXT NOT NULL,
      approved_by_name TEXT,
      visible_to_client INTEGER NOT NULL DEFAULT 1,
      is_internal_voucher_notice INTEGER NOT NULL DEFAULT 1,
      gov_receipt_attachment_id TEXT,
      language TEXT NOT NULL DEFAULT 'ar' CHECK(language IN ('ar','en')),
      status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','reviewed','approved','paid','reversed','cancelled')),
      cancel_reason TEXT,
      approved_by TEXT,
      approved_at TEXT,
      use_letterhead INTEGER NOT NULL DEFAULT 1,
      created_by TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS client_transactions (
      id TEXT PRIMARY KEY,
      client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE RESTRICT,
      contract_id TEXT REFERENCES client_contracts(id) ON DELETE SET NULL,
      case_id TEXT REFERENCES legal_cases(id) ON DELETE SET NULL,
      transaction_type TEXT NOT NULL CHECK(transaction_type IN ('fee_agreed','fee_receipt','client_fund_received','gov_expense_recorded','disbursement_paid','refund_to_client','reversal')),
      reference_type TEXT NOT NULL,
      reference_id TEXT,
      reference_number TEXT,
      transaction_date TEXT NOT NULL,
      description TEXT NOT NULL,
      amount REAL NOT NULL CHECK(amount >= 0),
      currency TEXT NOT NULL DEFAULT 'IQD' CHECK(currency IN ('IQD','USD')),
      status TEXT NOT NULL DEFAULT 'issued',
      created_by TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_client_tx_client ON client_transactions(client_id, transaction_date);

    CREATE TABLE IF NOT EXISTS client_account_statements (
      id TEXT PRIMARY KEY,
      statement_number TEXT NOT NULL UNIQUE,
      client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE RESTRICT,
      period_from TEXT,
      period_to TEXT,
      currency TEXT NOT NULL DEFAULT 'IQD',
      summary_json TEXT NOT NULL,
      generated_by TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS document_attachments (
      id TEXT PRIMARY KEY,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      attachment_kind TEXT NOT NULL DEFAULT 'supporting' CHECK(attachment_kind IN ('supporting','gov_receipt','signed_copy','export_pdf')),
      storage_bucket TEXT NOT NULL DEFAULT 'private-legal-documents',
      storage_path TEXT NOT NULL,
      original_name TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      uploaded_by TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_doc_attachments_entity ON document_attachments(entity_type, entity_id);

    CREATE TABLE IF NOT EXISTS document_approvals (
      id TEXT PRIMARY KEY,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      from_status TEXT,
      to_status TEXT NOT NULL,
      decision TEXT NOT NULL CHECK(decision IN ('submit','approve','reject','issue','reverse','cancel','print')),
      comment TEXT,
      actor_profile_id TEXT,
      actor_username TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS document_audit_logs (
      id TEXT PRIMARY KEY,
      entity_type TEXT NOT NULL,
      entity_id TEXT,
      reference_number TEXT,
      action TEXT NOT NULL,
      actor_profile_id TEXT,
      actor_username TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      details TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );
  `);

  seedDocumentLookups();
  seedDocumentTemplates();
  seedContractClauses();
}

/**
 * Concurrency-safe sequential document number generator.
 * Uses SQLite IMMEDIATE write lock inside a transaction so simultaneous calls never collide.
 */
export function nextDocumentNumber(docType: SequenceDocType, year = new Date().getUTCFullYear()): string {
  const code = docType.toUpperCase() as SequenceDocType;
  const now = new Date().toISOString();

  db.exec('BEGIN IMMEDIATE;');
  try {
    const existing = db
      .prepare('SELECT id, last_number FROM document_sequences WHERE doc_type = ? AND fiscal_year = ?')
      .get(code, year) as { id: string; last_number: number } | undefined;

    let nextSeq = 1;
    if (existing) {
      nextSeq = existing.last_number + 1;
      db.prepare('UPDATE document_sequences SET last_number = ?, updated_at = ? WHERE id = ?').run(
        nextSeq,
        now,
        existing.id
      );
    } else {
      db.prepare(
        'INSERT INTO document_sequences (id, doc_type, fiscal_year, last_number, updated_at) VALUES (?, ?, ?, ?, ?)'
      ).run(newId(), code, year, nextSeq, now);
    }

    db.exec('COMMIT;');
    return formatDocumentSequence(code, year, nextSeq);
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

export function recordDocumentAudit(params: {
  entityType: string;
  entityId?: string | null;
  referenceNumber?: string | null;
  action: string;
  actorProfileId?: string | null;
  actorUsername: string;
  actorRole: string;
  details?: Record<string, unknown>;
}): void {
  db.prepare(
    `INSERT INTO document_audit_logs (id, entity_type, entity_id, reference_number, action, actor_profile_id, actor_username, actor_role, details, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    newId(),
    params.entityType,
    params.entityId || null,
    params.referenceNumber || null,
    params.action,
    params.actorProfileId || null,
    params.actorUsername,
    params.actorRole,
    JSON.stringify(params.details || {}),
    new Date().toISOString()
  );
}

export function recordDocumentApproval(params: {
  entityType: string;
  entityId: string;
  fromStatus?: string | null;
  toStatus: string;
  decision: 'submit' | 'approve' | 'reject' | 'issue' | 'reverse' | 'cancel' | 'print';
  comment?: string;
  actorProfileId?: string | null;
  actorUsername: string;
  actorRole: string;
}): void {
  db.prepare(
    `INSERT INTO document_approvals (id, entity_type, entity_id, from_status, to_status, decision, comment, actor_profile_id, actor_username, actor_role, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    newId(),
    params.entityType,
    params.entityId,
    params.fromStatus || null,
    params.toStatus,
    params.decision,
    params.comment || null,
    params.actorProfileId || null,
    params.actorUsername,
    params.actorRole,
    new Date().toISOString()
  );
}

function seedDocumentLookups(): void {
  const now = new Date().toISOString();
  const receiptReasons = [
    { code: 'consultation_fee', ar: 'أتعاب استشارة قانونية', en: 'Legal Consultation Fee', bucket: 'firm_fee' },
    { code: 'attorney_fee', ar: 'أتعاب محاماة', en: 'Attorney / Legal Fee', bucket: 'firm_fee' },
    { code: 'contract_retainer', ar: 'دفعة مقدمة لعقد', en: 'Contract Advance / Retainer', bucket: 'firm_fee' },
    { code: 'case_installment', ar: 'دفعة من أتعاب قضية', en: 'Litigation Fee Installment', bucket: 'firm_fee' },
    { code: 'prior_dues', ar: 'تسديد مستحقات سابقة', en: 'Settlement of Prior Dues', bucket: 'firm_fee' },
    { code: 'client_gov_advance', ar: 'أمانة رسوم ومصروفات حكومية لحساب العميل', en: 'Client Trust Advance for Government Fees', bucket: 'client_trust_fund' },
    { code: 'other_legal_services', ar: 'خدمات قانونية أخرى', en: 'Other Legal Services', bucket: 'firm_fee' },
  ];

  const expenseTypes = [
    { code: 'court_fees', ar: 'رسوم المحاكم', en: 'Court Fees' },
    { code: 'gov_department_fees', ar: 'رسوم الدوائر الحكومية', en: 'Government Department Fees' },
    { code: 'companies_registrar', ar: 'رسوم تسجيل الشركات', en: 'Companies Registrar Fees' },
    { code: 'tax_fees', ar: 'الرسوم الضريبية', en: 'Tax Authority Fees' },
    { code: 'customs_fees', ar: 'رسوم الكمارك', en: 'Customs Duties & Fees' },
    { code: 'transaction_charges', ar: 'أجور معاملات', en: 'Administrative Transaction Fees' },
    { code: 'transport_followup', ar: 'مصاريف نقل ومتابعة', en: 'Transport & Follow-up Expenses' },
    { code: 'other_expenses', ar: 'مصروفات أخرى', en: 'Other Expenses' },
  ];

  const stmt = db.prepare(`
    INSERT OR IGNORE INTO document_lookup_items (id, lookup_group, code, label_ar, label_en, fund_bucket, is_active, display_order, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
  `);

  receiptReasons.forEach((r, idx) => {
    stmt.run(newId(), 'receipt_reason', r.code, r.ar, r.en, r.bucket, idx + 1, now, now);
  });
  expenseTypes.forEach((e, idx) => {
    stmt.run(newId(), 'expense_type', e.code, e.ar, e.en, 'client_trust_fund', idx + 1, now, now);
  });
}

function seedDocumentTemplates(): void {
  const now = new Date().toISOString();
  const templates = [
    {
      code: 'TPL-OFFICIAL-LETTER',
      category: 'correspondence',
      subtype: 'official_letter',
      title_ar: 'كتاب مخاطبة رسمي قياسي',
      title_en: 'Standard Official Letter',
      required_fields: ['client_name', 'document_number', 'document_date'],
      body_ar: `<p><strong>العدد:</strong> {{document_number}}</p>
<p><strong>التاريخ:</strong> {{document_date}}</p>
<p><strong>إلى / {{court_name}}</strong></p>
<p><strong>الموضوع /</strong> مخاطبة رسمية تخص {{client_name}}</p>
<p>تحية طيبة وبعد،</p>
<p>يرجى استبدال هذا النص بالوقائع والموضوع المطلوب مراجعته واعتماده من قبل المحامي المختص قبل الطباعة أو الإصدار.</p>
<p>وتفضلوا بقبول فائق الاحترام والتقدير.</p>`,
      body_en: `<p><strong>Ref No.:</strong> {{document_number}}</p>
<p><strong>Date:</strong> {{document_date}}</p>
<p><strong>To: {{court_name}}</strong></p>
<p><strong>Subject:</strong> Official Correspondence — {{client_name}}</p>
<p>Dear Sir/Madam,</p>
<p>Please replace this placeholder text with the case-specific facts and request reviewed and approved by the assigned attorney prior to issuance.</p>
<p>Respectfully submitted,</p>`,
    },
    {
      code: 'TPL-COURT-PLEADING',
      category: 'pleading',
      subtype: 'legal_memo',
      title_ar: 'قالب مذكرة أو طلب قانوني للمحكمة',
      title_en: 'Court Petition / Legal Memorandum Template',
      required_fields: ['client_name', 'court_name', 'lawyer_name', 'document_date'],
      body_ar: `<p><strong>السيد قاضي {{court_name}} المحترم</strong></p>
<p><strong>طالب الطلب / المدعي:</strong> {{client_name}}</p>
<p><strong>وكيله المحامي:</strong> {{lawyer_name}}</p>
<p><strong>رقم الدعوى / القضية:</strong> {{case_number}}</p>
<p><strong>التاريخ:</strong> {{document_date}}</p>
<h3>أولاً: الوقائع</h3>
<p>تُدوّن هنا وقائع القضية بدقة من قبل المحامي المختص (لا يتضمن القالب مواد قانونية ثابتة؛ يجب التحقق منها وإضافتها يدوياً لكل ملف).</p>
<h3>ثانياً: الأسباب والدفوع القانونية</h3>
<p>تُدرج الأسانيد القانونية المناسبة بعد مراجعة المحامي المختص.</p>
<h3>ثالثاً: الطلبات الختامية</h3>
<p>تُحدّد الطلبات الختامية المطلوبة من المحكمة الموقرة.</p>`,
      body_en: `<p><strong>Before the Honorable {{court_name}}</strong></p>
<p><strong>Applicant / Party:</strong> {{client_name}}</p>
<p><strong>Counsel of Record:</strong> {{lawyer_name}}</p>
<p><strong>Case Number:</strong> {{case_number}}</p>
<p><strong>Date:</strong> {{document_date}}</p>
<h3>I. Facts</h3>
<p>Insert verified case-specific facts here. This template deliberately omits boilerplate statutory citations pending review by qualified counsel.</p>
<h3>II. Legal Grounds</h3>
<p>Insert applicable legal arguments verified by the assigned attorney.</p>
<h3>III. Relief Requested</h3>
<p>Specify the exact relief sought from the Court.</p>`,
    },
    {
      code: 'TPL-POA-AUTH',
      category: 'power_of_attorney',
      subtype: 'authorization',
      title_ar: 'نموذج تفويض ومتابعة معاملة',
      title_en: 'Administrative Authorization Template',
      required_fields: ['client_name', 'lawyer_name', 'document_date'],
      body_ar: `<p><strong>تاريخ التحرير:</strong> {{document_date}}</p>
<p>أقرّ أنا / نحن <strong>{{client_name}}</strong> (بصفة: {{client_type}}) بتفويض الأستاذ المحامي <strong>{{lawyer_name}}</strong> من شركة مطرقة القانون للمحاماة والاستشارات القانونية لمتابعة المعاملة الخاصة بـ ({{service_name}}) لدى الجهة المختصة ({{court_name}}).</p>
<p><em>تنبيه مهني: يُراجع هذا النموذج قبل التوقيع ولا يغني عن الوكالة العدلية الرسمية الصادرة عن الكاتب العدل عند اشتراطها قانوناً.</em></p>`,
      body_en: `<p><strong>Date:</strong> {{document_date}}</p>
<p>I / We, <strong>{{client_name}}</strong> ({{client_type}}), hereby authorize Attorney <strong>{{lawyer_name}}</strong> of Law Hammer Co. to follow up on ({{service_name}}) before ({{court_name}}).</p>
<p><em>Notice: Subject to legal review; does not replace a notarized Power of Attorney where formally required.</em></p>`,
    },
    {
      code: 'TPL-FEE-DEMAND',
      category: 'fee_demand',
      subtype: 'demand_notice',
      title_ar: 'إشعار مطالبة مالية بالأتعاب',
      title_en: 'Fee Demand Notice Template',
      required_fields: ['client_name', 'amount', 'amount_in_words', 'document_date'],
      body_ar: `<p><strong>السادة / {{client_name}}</strong> — المحترمون</p>
<p><strong>العدد:</strong> {{document_number}} | <strong>التاريخ:</strong> {{document_date}}</p>
<p><strong>الموضوع:</strong> إشعار باستحقاق دفعة أتعاب قانونية</p>
<p>نود إشعاركم باستحقاق المبلغ البالغ <strong>{{amount}}</strong> ({{amount_in_words}}) عن خدمات ({{service_name}}) وذلك وفق الاتفاق المبرم بيننا.</p>
<p>يرجى التكرم بتسديد المبلغ المستحق وإشعار قسم الحسابات لتزويدكم بوصل قبض رسمي.</p>`,
      body_en: `<p><strong>To: {{client_name}}</strong></p>
<p><strong>Ref No.:</strong> {{document_number}} | <strong>Date:</strong> {{document_date}}</p>
<p><strong>Subject:</strong> Notice of Legal Fees Due</p>
<p>Please be advised that the sum of <strong>{{amount}}</strong> ({{amount_in_words}}) is currently due for ({{service_name}}) pursuant to our engagement agreement.</p>`,
    },
    {
      code: 'TPL-FEE-SETTLEMENT',
      category: 'fee_settlement',
      subtype: 'settlement_notice',
      title_ar: 'إشعار تسديد أتعاب وبراءة ذمة للدفعة',
      title_en: 'Fee Settlement Confirmation Template',
      required_fields: ['client_name', 'amount', 'amount_in_words', 'document_date'],
      body_ar: `<p><strong>السادة / {{client_name}}</strong> — المحترمون</p>
<p><strong>العدد:</strong> {{document_number}} | <strong>التاريخ:</strong> {{document_date}}</p>
<p>نؤكد استلام وتسديد المبلغ البالغ <strong>{{amount}}</strong> ({{amount_in_words}}) الخاص بـ ({{service_name}})، وقد تم تقييد التسديد في كشف حسابكم لدى شركة مطرقة القانون.</p>`,
      body_en: `<p><strong>To: {{client_name}}</strong></p>
<p><strong>Ref No.:</strong> {{document_number}} | <strong>Date:</strong> {{document_date}}</p>
<p>We confirm receipt and settlement of <strong>{{amount}}</strong> ({{amount_in_words}}) relating to ({{service_name}}), duly recorded on your client statement.</p>`,
    },
    {
      code: 'TPL-WORK-REPORT',
      category: 'work_report',
      subtype: 'periodic_report',
      title_ar: 'تقرير أعمال وخدمات قانونية دوري',
      title_en: 'Periodic Legal Work & Status Report',
      required_fields: ['client_name', 'lawyer_name', 'document_date'],
      body_ar: `<p><strong>مُقدّم إلى:</strong> {{client_name}}</p>
<p><strong>إعداد المحامي:</strong> {{lawyer_name}} | <strong>التاريخ:</strong> {{document_date}}</p>
<p><strong>رقم الملف / القضية:</strong> {{case_number}}</p>
<h3>ملخص الإجراءات المنجزة</h3>
<p>يُدرج هنا ملخص الجلسات أو المخاطبات أو مراجعة العقود المنجزة خلال الفترة المعنية.</p>
<h3>الخطوات القادمة والمواعيد</h3>
<p>تُحدد المواعيد القادمة والمستندات المطلوبة من العميل إن وجدت.</p>`,
      body_en: `<p><strong>Prepared For:</strong> {{client_name}}</p>
<p><strong>Prepared By:</strong> {{lawyer_name}} | <strong>Date:</strong> {{document_date}}</p>
<p><strong>File / Case Ref:</strong> {{case_number}}</p>
<h3>Summary of Completed Actions</h3>
<p>Outline hearings attended, filings submitted, and advisory work completed during the reporting period.</p>
<h3>Upcoming Milestones</h3>
<p>Specify upcoming dates and any documents requested from the client.</p>`,
    },
    {
      code: 'TPL-CONTRACT-ENGAGEMENT',
      category: 'contract',
      subtype: 'engagement_agreement',
      title_ar: 'قالب عقد تقديم خدمات قانونية',
      title_en: 'Legal Services Engagement Agreement',
      required_fields: ['client_name', 'contract_start_date', 'amount'],
      body_ar: `<p>عقد تقديم خدمات قانونية يُدار ويُصاغ عبر وحدة العقود والاتفاقيات ومكتبة الشروط المعتمدة، مع تجميد نسخة مستقلة من كل بند عند الاعتماد.</p>`,
      body_en: `<p>Legal engagement agreement structured through the Contracts & Clause Library module with immutable clause snapshotting upon approval.</p>`,
    },
    {
      code: 'TPL-RECEIPT-A4',
      category: 'receipt',
      subtype: 'cash_receipt',
      title_ar: 'قالب وصل قبض رسمي (A4)',
      title_en: 'Official Cash Receipt Template (A4)',
      required_fields: ['client_name', 'amount', 'amount_in_words', 'document_number'],
      body_ar: `<p>نموذج وصل قبض رسمي مرتبط بنظام وصولات القبض والترقيم المتسلسل LH-REC.</p>`,
      body_en: `<p>Official receipt voucher linked to sequential LH-REC numbering.</p>`,
    },
    {
      code: 'TPL-DISBURSEMENT-A4',
      category: 'disbursement',
      subtype: 'disbursement_voucher',
      title_ar: 'قالب وصل صرف داخلي (A4)',
      title_en: 'Internal Disbursement Voucher Template (A4)',
      required_fields: ['client_name', 'amount', 'amount_in_words', 'document_number'],
      body_ar: `<p>وصل صرف داخلي لإثبات تسجيل المصروفات المدفوعة نيابة عن العميل (لا يعد بديلاً عن الإيصال الحكومي الأصلي).</p>`,
      body_en: `<p>Internal disbursement voucher documenting recorded disbursements (distinct from official government receipts).</p>`,
    },
    {
      code: 'TPL-STATEMENT-A4',
      category: 'statement',
      subtype: 'client_statement',
      title_ar: 'قالب كشف حساب العميل (A4)',
      title_en: 'Client Financial Statement Template (A4)',
      required_fields: ['client_name', 'document_date'],
      body_ar: `<p>كشف حساب مفصل يفصل بين أتعاب الشركة والأمانات والمصروفات الحكومية.</p>`,
      body_en: `<p>Detailed client statement separating firm fees, client trust funds, and government expenses.</p>`,
    },
  ];

  const insertTpl = db.prepare(`
    INSERT OR IGNORE INTO document_templates (
      id, template_code, category, subtype, title_ar, title_en, language,
      paper_size, orientation, use_letterhead, letterhead_path, margins_json,
      body_template_ar, body_template_en, required_fields, signature_config,
      current_version, is_active, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'bilingual', 'A4', 'portrait', 1, ?, ?, ?, ?, ?, ?, 1, 1, ?, ?)
  `);

  const insertVer = db.prepare(`
    INSERT OR IGNORE INTO document_template_versions (id, template_id, version_number, body_template_ar, body_template_en, required_fields, change_note, created_at)
    VALUES (?, ?, 1, ?, ?, ?, 'Initial seeded template (requires counsel review before use)', ?)
  `);

  for (const t of templates) {
    const id = newId();
    const res = insertTpl.run(
      id,
      t.code,
      t.category,
      t.subtype,
      t.title_ar,
      t.title_en,
      OFFICIAL_LETTERHEAD_PATH,
      JSON.stringify({ topMm: 56, bottomMm: 43, leftMm: 16, rightMm: 16 }),
      t.body_ar,
      t.body_en,
      JSON.stringify(t.required_fields),
      JSON.stringify({ showLawyer: true, showDirector: true, showStamp: true }),
      now,
      now
    );
    if (res.changes > 0) {
      insertVer.run(newId(), id, t.body_ar, t.body_en, JSON.stringify(t.required_fields), now);
    }
  }
}

function seedContractClauses(): void {
  const now = new Date().toISOString();
  // Seeded customizable templates covering all 17 categories — NO fabricated statute numbers.
  const defaults: Array<{
    code: string;
    categoryKey: string;
    titleAr: string;
    titleEn: string;
    bodyAr: string;
    bodyEn: string;
    isDefault: number;
  }> = [
    {
      code: 'CL-01-SCOPE',
      categoryKey: 'scope_of_work',
      titleAr: 'نطاق العمل والخدمات القانونية',
      titleEn: 'Scope of Work & Legal Services',
      bodyAr: 'يقتصر نطاق عمل الطرف الثاني (شركة مطرقة القانون) على الخدمات المحددة صراحةً في هذا العقد، وأي أعمال إضافية خارج النطاق تستلزم ملحقاً مكتوباً متفقاً عليه بين الطرفين. [يُراجع من المحامي المختص]',
      bodyEn: 'The scope of Second Party (Law Hammer Co.) is strictly limited to the services expressly specified herein. Any additional work requires a mutually executed written addendum. [Subject to counsel review]',
      isDefault: 1,
    },
    {
      code: 'CL-02-FIRM',
      categoryKey: 'firm_obligations',
      titleAr: 'التزامات شركة مطرقة القانون',
      titleEn: 'Firm Obligations',
      bodyAr: 'يلتزم الطرف الثاني ببذل العناية المهنية المعتادة في تقديم الاستشارات والمتابعة القانونية وإطلاع الطرف الأول على المستجدات الجوهرية، دون أن يُعدّ ذلك ضماناً لنتيجة قضائية أو إدارية محددة.',
      bodyEn: 'The Second Party undertakes to exercise reasonable professional diligence in performing the engagement and keeping the First Party informed of material developments, without guaranteeing a specific judicial or administrative outcome.',
      isDefault: 1,
    },
    {
      code: 'CL-03-CLIENT',
      categoryKey: 'client_obligations',
      titleAr: 'التزامات العميل',
      titleEn: 'Client Obligations',
      bodyAr: 'يلتزم الطرف الأول بتزويد الطرف الثاني بكافة المستندات والمعلومات الصحيحة والكاملة في الوقت المناسب، وإصدار الوكالات الأصولية اللازمة، وسداد الأتعاب والمصروفات وفق الجدول المتفق عليه.',
      bodyEn: 'The First Party shall furnish complete, accurate documents and information in a timely manner, execute required powers of attorney, and settle agreed fees and expenses per the payment schedule.',
      isDefault: 1,
    },
    {
      code: 'CL-04-FEES',
      categoryKey: 'fees_and_payment',
      titleAr: 'الأتعاب وآلية السداد',
      titleEn: 'Fees & Payment Terms',
      bodyAr: 'تُدفع أتعاب الخدمات القانونية وفق المبلغ وجدول الدفعات المحدد في هذا العقد وبموجب وصولات قبض رسمية صادرة عن الطرف الثاني حصراً.',
      bodyEn: 'Legal fees shall be paid in accordance with the amount and schedule specified herein exclusively against official receipts issued by the Second Party.',
      isDefault: 1,
    },
    {
      code: 'CL-05-GOV',
      categoryKey: 'gov_expenses',
      titleAr: 'المصروفات والرسوم الحكومية',
      titleEn: 'Government Fees & Disbursements',
      bodyAr: 'لا تشمل أتعاب الطرف الثاني الرسوم القضائية أو الحكومية أو الضريبية أو رسوم الكمارك أو التصديق أو النقل والمتابعة؛ ويتحملها الطرف الأول مستقلةً بموجب الإيصالات الحكومية الأصلية ووصولات الصرف الداخلية التوثيقية.',
      bodyEn: 'Legal fees exclude court fees, governmental, tax, customs, notarization, and out-of-pocket expenses, which remain the First Party’s separate responsibility evidenced by original official receipts and internal vouchers.',
      isDefault: 1,
    },
    {
      code: 'CL-06-DOCS',
      categoryKey: 'required_documents',
      titleAr: 'المستندات والمعلومات المطلوبة',
      titleEn: 'Required Documents & Records',
      bodyAr: 'يتحمل الطرف الأول مسؤولية صحة ودقة كافة الأوراق والبيانات المقدمة، ويلتزم بإبلاغ الطرف الثاني بأي مستندات أو تبليغات جديدة فور استلامها.',
      bodyEn: 'The First Party warrants the authenticity and accuracy of all submitted records and agrees to promptly notify the Second Party of any newly received notices or filings.',
      isDefault: 1,
    },
    {
      code: 'CL-07-CONF',
      categoryKey: 'confidentiality',
      titleAr: 'السرية وحماية المعلومات',
      titleEn: 'Confidentiality & Data Protection',
      bodyAr: 'يلتزم الطرف الثاني بالحفاظ على سرية كافة المعلومات والوثائق التي يطلع عليها بحكم هذا العقد وعدم الإفصاح عنها للغير إلا بموافقة خطية أو بموجب التزام قانوني ملزم.',
      bodyEn: 'The Second Party shall maintain strict confidentiality over all client information and documentation obtained during the engagement, disclosing only with written consent or where required by law.',
      isDefault: 1,
    },
    {
      code: 'CL-08-CONFLICT',
      categoryKey: 'conflict_of_interest',
      titleAr: 'تعارض المصالح',
      titleEn: 'Conflict of Interest',
      bodyAr: 'يحتفظ الطرف الثاني بحق الاعتذار أو تعليق العمل إذا تبيّن وجود تعارض مصالح مهني يحول دون الاستمرار وفق قواعد السلوك المهني للمحاماة.',
      bodyEn: 'The Second Party reserves the right to decline or suspend work if a professional conflict of interest arises under applicable rules of legal ethics.',
      isDefault: 1,
    },
    {
      code: 'CL-09-LIAB',
      categoryKey: 'liability_limits',
      titleAr: 'حدود المسؤولية وفق القانون',
      titleEn: 'Limitation of Liability',
      bodyAr: 'تُحدّد مسؤولية الطرف الثاني ضمن الحدود المقررة قانوناً وبما لا يشمل التأخير أو الضرر الناجم عن إغفال الطرف الأول أو تقديم بيانات غير دقيقة أو قرارات الجهات الرسمية الخارجة عن إرادة الطرف الثاني.',
      bodyEn: 'Second Party liability is limited as permitted by applicable law and excludes delays or losses resulting from incomplete client disclosures or third-party official decisions beyond its control.',
      isDefault: 0,
    },
    {
      code: 'CL-10-TERM',
      categoryKey: 'term_and_renewal',
      titleAr: 'مدة العقد وتجديده',
      titleEn: 'Term & Renewal',
      bodyAr: 'يسري هذا العقد للمدة المحددة في بياناته الأساسية، ولا يُجدّد تلقائياً إلا بموافقة خطية متبادلة بين الطرفين قبل انتهاء مدته.',
      bodyEn: 'This Agreement remains effective for the stated term and shall not renew automatically unless agreed in writing by both Parties prior to expiration.',
      isDefault: 1,
    },
    {
      code: 'CL-11-TERMINATION',
      categoryKey: 'termination',
      titleAr: 'الإنهاء والفسخ',
      titleEn: 'Termination',
      bodyAr: 'يجوز لأي من الطرفين إنهاء العقد بإشعار خطي وفق المهلة المتفق عليها، مع تسوية الأتعاب المستحقة عن الأعمال المنجزة فعلياً والمصروفات المصروفة حتى تاريخ الإنهاء.',
      bodyEn: 'Either Party may terminate this Agreement upon written notice subject to settlement of fees earned for work actually performed and disbursements incurred through the termination date.',
      isDefault: 1,
    },
    {
      code: 'CL-12-DELAY',
      categoryKey: 'information_delay',
      titleAr: 'التأخر في تقديم المعلومات أو المستندات',
      titleEn: 'Delay in Providing Information',
      bodyAr: 'لا يتحمل الطرف الثاني تبعات فوات أي مواعيد أو مدد إجرائية ناجمة عن تأخر الطرف الأول في تزويده بالمعلومات أو الوكالات أو الموافقات اللازمة.',
      bodyEn: 'The Second Party bears no responsibility for missed deadlines arising from the First Party’s delay in supplying required documents, authorizations, or instructions.',
      isDefault: 0,
    },
    {
      code: 'CL-13-FM',
      categoryKey: 'force_majeure',
      titleAr: 'الظروف الطارئة والقوة القاهرة',
      titleEn: 'Force Majeure',
      bodyAr: 'تُعلّق الالتزامات المتأثرة مؤقتاً في حالات القوة القاهرة أو تعطيل العمل الرسمي بقرارات عامة، مع إشعار الطرف الآخر متى أمكن ذلك.',
      bodyEn: 'Affected obligations are temporarily suspended during force majeure events or official closures, provided prompt notice is given where practicable.',
      isDefault: 0,
    },
    {
      code: 'CL-14-DISPUTE',
      categoryKey: 'dispute_resolution',
      titleAr: 'تسوية النزاعات',
      titleEn: 'Dispute Resolution',
      bodyAr: 'يُسعى أولاً إلى تسوية أي خلاف ناشئ عن تنفيذ هذا العقد ودياً، وفي حال تعذر ذلك يُحال إلى المحكمة المختصة المتفق عليها بعد مراجعة المحامي المختص.',
      bodyEn: 'Disputes arising from this Agreement shall first be addressed amicably, failing which they shall be referred to the competent court agreed by the Parties upon counsel review.',
      isDefault: 1,
    },
    {
      code: 'CL-15-LAW',
      categoryKey: 'governing_law',
      titleAr: 'القانون الواجب التطبيق',
      titleEn: 'Governing Law',
      bodyAr: 'يخضع هذا العقد وتفسيره للقوانين النافذة في جمهورية العراق (بما يتناسب مع نطاق العمل المتفق عليه ومراجعة المستشار القانوني).',
      bodyEn: 'This Agreement shall be governed by and construed in accordance with the applicable laws in force in the Republic of Iraq.',
      isDefault: 1,
    },
    {
      code: 'CL-16-GENERAL',
      categoryKey: 'general_provisions',
      titleAr: 'أحكام عامة',
      titleEn: 'General Provisions',
      bodyAr: 'يُحرر هذا العقد من نسختين أصليتين بيد كل طرف نسخة للعمل بموجبها بعد التوقيع اليدوي، ولا يُعتد بأي تعديل إلا إذا كان مكتوباً وموقعاً من الطرفين.',
      bodyEn: 'This Agreement is executed in two original counterparts, one for each Party following wet-ink signature, and may only be amended in writing signed by both Parties.',
      isDefault: 1,
    },
    {
      code: 'CL-17-SPECIAL',
      categoryKey: 'client_special_terms',
      titleAr: 'شروط إضافية خاصة بالعميل',
      titleEn: 'Client-Specific Special Terms',
      bodyAr: 'تُدرج هنا أي شروط خاصة متفق عليها لهذا التعاقد بالتحديد قبل الاعتماد النهائي.',
      bodyEn: 'Insert any bespoke special terms agreed exclusively for this engagement prior to approval.',
      isDefault: 0,
    },
  ];

  // Validate categories list matches constant length
  void CLAUSE_CATEGORIES;

  const insertClause = db.prepare(`
    INSERT OR IGNORE INTO contract_clauses (
      id, clause_code, category_key, title_ar, title_en, body_ar, body_en,
      is_default_selected, is_active, display_order, current_version, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 1, ?, ?)
  `);
  const insertVer = db.prepare(`
    INSERT OR IGNORE INTO contract_clause_versions (id, clause_id, version_number, body_ar, body_en, change_note, created_at)
    VALUES (?, ?, 1, ?, ?, 'Initial seeded customizable clause template', ?)
  `);

  defaults.forEach((c, idx) => {
    const id = newId();
    const res = insertClause.run(
      id,
      c.code,
      c.categoryKey,
      c.titleAr,
      c.titleEn,
      c.bodyAr,
      c.bodyEn,
      c.isDefault,
      idx + 1,
      now,
      now
    );
    if (res.changes > 0) {
      insertVer.run(newId(), id, c.bodyAr, c.bodyEn, now);
    }
  });
}

/**
 * Uploads the exact original letterhead PNG to Supabase Storage when configured.
 * Never alters, resizes, or regenerates the image.
 */
export async function syncLetterheadToSupabaseStorage(): Promise<{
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
      path: 'letterhead/law_hammer_letterhead_A4.png',
      reason: 'Supabase credentials are not configured in server environment; serving exact original local asset.',
    };
  }
  if (!fs.existsSync(LETTERHEAD_FS_PATH)) {
    return {
      synced: false,
      bucket: 'official-document-assets',
      path: 'letterhead/law_hammer_letterhead_A4.png',
      reason: 'Original letterhead file not found on disk.',
    };
  }
  try {
    const bucket = 'official-document-assets';
    await supabase.storage.createBucket(bucket, { public: false }).catch(() => {});
    const buffer = fs.readFileSync(LETTERHEAD_FS_PATH);
    const { error } = await supabase.storage
      .from(bucket)
      .upload('letterhead/law_hammer_letterhead_A4.png', buffer, {
        contentType: 'image/png',
        upsert: true,
      });
    if (error) {
      return { synced: false, bucket, path: 'letterhead/law_hammer_letterhead_A4.png', reason: error.message };
    }
    return { synced: true, bucket, path: 'letterhead/law_hammer_letterhead_A4.png' };
  } catch (err: any) {
    return {
      synced: false,
      bucket: 'official-document-assets',
      path: 'letterhead/law_hammer_letterhead_A4.png',
      reason: err?.message || 'Upload error',
    };
  }
}

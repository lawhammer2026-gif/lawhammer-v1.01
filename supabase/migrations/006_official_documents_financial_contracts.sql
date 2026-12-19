-- LAW HAMMER – Official Documents, Legal Forms, Financial Receipts/Disbursements & Engagement Contracts
-- Migration 006 (PostgreSQL / Supabase)
-- NOTE: Safe additive migration. Preserves all existing tables and data.

-- 0. Add ACCOUNTANT role to app_role enum if using enum type
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'app_role') THEN
    ALTER TYPE app_role ADD VALUE IF NOT EXISTS 'ACCOUNTANT';
  END IF;
EXCEPTION WHEN others THEN NULL;
END $$;

-- 1. Clients Directory (Unified Client Dossier)
CREATE TABLE IF NOT EXISTS public.clients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_code TEXT NOT NULL UNIQUE,
  client_type TEXT NOT NULL CHECK (client_type IN ('company','office','individual','organization')),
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
  linked_booking_id UUID REFERENCES public.bookings(id) ON DELETE SET NULL,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_clients_name_phone ON public.clients(full_name, phone);

-- 2. Transactional Document Sequences (Concurrency-safe sequential numbering)
CREATE TABLE IF NOT EXISTS public.document_sequences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  doc_type TEXT NOT NULL,
  fiscal_year INT NOT NULL,
  last_number INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(doc_type, fiscal_year)
);

CREATE OR REPLACE FUNCTION public.next_document_number(p_doc_type TEXT, p_year INT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_seq INT;
BEGIN
  INSERT INTO public.document_sequences (doc_type, fiscal_year, last_number, updated_at)
  VALUES (UPPER(p_doc_type), p_year, 1, NOW())
  ON CONFLICT (doc_type, fiscal_year)
  DO UPDATE SET
    last_number = public.document_sequences.last_number + 1,
    updated_at = NOW()
  RETURNING last_number INTO v_seq;

  RETURN 'LH-' || UPPER(p_doc_type) || '-' || p_year::TEXT || '-' || LPAD(v_seq::TEXT, 5, '0');
END;
$$;

-- 3. Document Templates & Versions
CREATE TABLE IF NOT EXISTS public.document_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  template_code TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL CHECK (category IN ('pleading','correspondence','power_of_attorney','contract','receipt','disbursement','statement','fee_demand','fee_settlement','work_report','custom')),
  subtype TEXT,
  title_ar TEXT NOT NULL,
  title_en TEXT DEFAULT '',
  language TEXT NOT NULL DEFAULT 'ar' CHECK (language IN ('ar','en','bilingual')),
  paper_size TEXT NOT NULL DEFAULT 'A4',
  orientation TEXT NOT NULL DEFAULT 'portrait' CHECK (orientation IN ('portrait','landscape')),
  use_letterhead BOOLEAN NOT NULL DEFAULT TRUE,
  letterhead_path TEXT NOT NULL DEFAULT 'official-document-assets/law_hammer_letterhead_A4.png',
  margins_json JSONB NOT NULL DEFAULT '{"topMm":56,"bottomMm":43,"leftMm":16,"rightMm":16}'::jsonb,
  body_template_ar TEXT NOT NULL DEFAULT '',
  body_template_en TEXT NOT NULL DEFAULT '',
  required_fields JSONB NOT NULL DEFAULT '[]'::jsonb,
  signature_config JSONB NOT NULL DEFAULT '{"showLawyer":true,"showDirector":true,"showStamp":true}'::jsonb,
  current_version INT NOT NULL DEFAULT 1,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.document_template_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id UUID NOT NULL REFERENCES public.document_templates(id) ON DELETE CASCADE,
  version_number INT NOT NULL,
  body_template_ar TEXT NOT NULL,
  body_template_en TEXT NOT NULL DEFAULT '',
  required_fields JSONB NOT NULL DEFAULT '[]'::jsonb,
  change_note TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(template_id, version_number)
);

-- 4. Legal Documents & Official Correspondence
CREATE TABLE IF NOT EXISTS public.legal_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_number TEXT UNIQUE,
  category TEXT NOT NULL,
  subtype TEXT,
  template_id UUID REFERENCES public.document_templates(id) ON DELETE SET NULL,
  client_id UUID REFERENCES public.clients(id) ON DELETE SET NULL,
  case_id UUID REFERENCES public.legal_cases(id) ON DELETE SET NULL,
  booking_id UUID REFERENCES public.bookings(id) ON DELETE SET NULL,
  assigned_lawyer_id UUID REFERENCES public.team_members(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  subject TEXT,
  language TEXT NOT NULL DEFAULT 'ar' CHECK (language IN ('ar','en')),
  document_date DATE NOT NULL,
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
  variables_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  attachments_summary TEXT,
  use_letterhead BOOLEAN NOT NULL DEFAULT TRUE,
  paper_orientation TEXT NOT NULL DEFAULT 'portrait' CHECK (paper_orientation IN ('portrait','landscape')),
  show_stamp BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','under_review','director_review','approved','issued','archived','cancelled')),
  current_version INT NOT NULL DEFAULT 1,
  cancel_reason TEXT,
  approved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  printed_count INT NOT NULL DEFAULT 0,
  last_printed_at TIMESTAMPTZ,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_legal_docs_client_status ON public.legal_documents(client_id, status);
CREATE INDEX IF NOT EXISTS idx_legal_docs_number ON public.legal_documents(document_number);

CREATE TABLE IF NOT EXISTS public.legal_document_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES public.legal_documents(id) ON DELETE CASCADE,
  version_number INT NOT NULL,
  title TEXT NOT NULL,
  body_html TEXT NOT NULL,
  variables_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  change_note TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(document_id, version_number)
);

-- 5. Contract Clauses Library (17 categories), Versions & Contracts
CREATE TABLE IF NOT EXISTS public.contract_clauses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clause_code TEXT NOT NULL UNIQUE,
  category_key TEXT NOT NULL,
  title_ar TEXT NOT NULL,
  title_en TEXT DEFAULT '',
  body_ar TEXT NOT NULL,
  body_en TEXT DEFAULT '',
  is_default_selected BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  display_order INT NOT NULL DEFAULT 0,
  current_version INT NOT NULL DEFAULT 1,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.contract_clause_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clause_id UUID NOT NULL REFERENCES public.contract_clauses(id) ON DELETE CASCADE,
  version_number INT NOT NULL,
  body_ar TEXT NOT NULL,
  body_en TEXT DEFAULT '',
  change_note TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(clause_id, version_number)
);

CREATE TABLE IF NOT EXISTS public.client_contracts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_number TEXT UNIQUE,
  client_id UUID NOT NULL REFERENCES public.clients(id) ON DELETE RESTRICT,
  case_id UUID REFERENCES public.legal_cases(id) ON DELETE SET NULL,
  template_id UUID REFERENCES public.document_templates(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  language TEXT NOT NULL DEFAULT 'ar' CHECK (language IN ('ar','en')),
  contract_date DATE NOT NULL,
  execution_place TEXT DEFAULT 'بغداد — جمهورية العراق',
  party_one_type TEXT NOT NULL CHECK (party_one_type IN ('company','office','individual','organization')),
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
  service_scope JSONB NOT NULL DEFAULT '[]'::jsonb,
  custom_scope TEXT,
  start_date DATE,
  end_date DATE,
  fee_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'IQD' CHECK (currency IN ('IQD','USD')),
  payment_method TEXT,
  payment_schedule JSONB NOT NULL DEFAULT '[]'::jsonb,
  witnesses_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  use_letterhead BOOLEAN NOT NULL DEFAULT TRUE,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','pending_review','pending_client_approval','ready_for_signature','signed','active','expired','terminated','cancelled')),
  is_frozen_snapshot BOOLEAN NOT NULL DEFAULT FALSE,
  cancel_reason TEXT,
  renewed_from_id UUID REFERENCES public.client_contracts(id) ON DELETE SET NULL,
  approved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

-- Snapshotted clauses per contract (immutable copy so editing library never alters historical contracts)
CREATE TABLE IF NOT EXISTS public.contract_selected_clauses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id UUID NOT NULL REFERENCES public.client_contracts(id) ON DELETE CASCADE,
  source_clause_id UUID REFERENCES public.contract_clauses(id) ON DELETE SET NULL,
  source_version INT,
  category_key TEXT NOT NULL,
  title_ar TEXT NOT NULL,
  title_en TEXT DEFAULT '',
  body_ar TEXT NOT NULL,
  body_en TEXT DEFAULT '',
  display_order INT NOT NULL DEFAULT 0,
  is_custom BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Receipts & Disbursement Vouchers (Immutable once approved/issued)
CREATE TABLE IF NOT EXISTS public.receipts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_number TEXT NOT NULL UNIQUE,
  issue_date DATE NOT NULL,
  client_id UUID NOT NULL REFERENCES public.clients(id) ON DELETE RESTRICT,
  contract_id UUID REFERENCES public.client_contracts(id) ON DELETE SET NULL,
  case_id UUID REFERENCES public.legal_cases(id) ON DELETE SET NULL,
  fund_bucket TEXT NOT NULL DEFAULT 'firm_fee' CHECK (fund_bucket IN ('firm_fee','client_trust_fund')),
  amount NUMERIC(18,2) NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL DEFAULT 'IQD' CHECK (currency IN ('IQD','USD')),
  amount_words_ar TEXT NOT NULL,
  amount_words_en TEXT NOT NULL,
  payment_method TEXT NOT NULL CHECK (payment_method IN ('cash','bank_transfer','electronic','other')),
  receipt_reason TEXT NOT NULL,
  description TEXT,
  period_label TEXT,
  previous_balance NUMERIC(18,2) NOT NULL DEFAULT 0,
  remaining_balance NUMERIC(18,2) NOT NULL DEFAULT 0,
  received_by_name TEXT NOT NULL,
  accountant_name TEXT,
  language TEXT NOT NULL DEFAULT 'ar' CHECK (language IN ('ar','en')),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','reviewed','issued','reversed','cancelled')),
  reversal_reason TEXT,
  reversed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reversed_at TIMESTAMPTZ,
  approved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  use_letterhead BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.disbursement_vouchers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  voucher_number TEXT NOT NULL UNIQUE,
  disbursement_date DATE NOT NULL,
  client_id UUID NOT NULL REFERENCES public.clients(id) ON DELETE RESTRICT,
  contract_id UUID REFERENCES public.client_contracts(id) ON DELETE SET NULL,
  case_id UUID REFERENCES public.legal_cases(id) ON DELETE SET NULL,
  beneficiary_name TEXT NOT NULL,
  government_entity TEXT,
  expense_type TEXT NOT NULL,
  description TEXT NOT NULL,
  amount NUMERIC(18,2) NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL DEFAULT 'IQD' CHECK (currency IN ('IQD','USD')),
  amount_words_ar TEXT NOT NULL,
  amount_words_en TEXT NOT NULL,
  payment_method TEXT NOT NULL CHECK (payment_method IN ('cash','bank_transfer','electronic','other')),
  executed_by_name TEXT NOT NULL,
  approved_by_name TEXT,
  visible_to_client BOOLEAN NOT NULL DEFAULT TRUE,
  is_internal_voucher_notice BOOLEAN NOT NULL DEFAULT TRUE,
  gov_receipt_attachment_id UUID,
  language TEXT NOT NULL DEFAULT 'ar' CHECK (language IN ('ar','en')),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','reviewed','approved','paid','reversed','cancelled')),
  cancel_reason TEXT,
  approved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  use_letterhead BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Client Ledger Transactions & Statements
CREATE TABLE IF NOT EXISTS public.client_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES public.clients(id) ON DELETE RESTRICT,
  contract_id UUID REFERENCES public.client_contracts(id) ON DELETE SET NULL,
  case_id UUID REFERENCES public.legal_cases(id) ON DELETE SET NULL,
  transaction_type TEXT NOT NULL CHECK (transaction_type IN ('fee_agreed','fee_receipt','client_fund_received','gov_expense_recorded','disbursement_paid','refund_to_client','reversal')),
  reference_type TEXT NOT NULL,
  reference_id UUID,
  reference_number TEXT,
  transaction_date DATE NOT NULL,
  description TEXT NOT NULL,
  amount NUMERIC(18,2) NOT NULL CHECK (amount >= 0),
  currency TEXT NOT NULL DEFAULT 'IQD' CHECK (currency IN ('IQD','USD')),
  status TEXT NOT NULL DEFAULT 'issued',
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_client_tx_client ON public.client_transactions(client_id, transaction_date);

CREATE TABLE IF NOT EXISTS public.client_account_statements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  statement_number TEXT NOT NULL UNIQUE,
  client_id UUID NOT NULL REFERENCES public.clients(id) ON DELETE RESTRICT,
  period_from DATE,
  period_to DATE,
  currency TEXT NOT NULL DEFAULT 'IQD',
  summary_json JSONB NOT NULL,
  generated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Private Document Attachments, Approvals & Audit Logs
CREATE TABLE IF NOT EXISTS public.document_attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type TEXT NOT NULL,
  entity_id UUID NOT NULL,
  attachment_kind TEXT NOT NULL DEFAULT 'supporting' CHECK (attachment_kind IN ('supporting','gov_receipt','signed_copy','export_pdf')),
  storage_bucket TEXT NOT NULL DEFAULT 'private-legal-documents',
  storage_path TEXT NOT NULL,
  original_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes BIGINT NOT NULL,
  uploaded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_doc_attachments_entity ON public.document_attachments(entity_type, entity_id);

CREATE TABLE IF NOT EXISTS public.document_approvals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type TEXT NOT NULL,
  entity_id UUID NOT NULL,
  from_status TEXT,
  to_status TEXT NOT NULL,
  decision TEXT NOT NULL CHECK (decision IN ('submit','approve','reject','issue','reverse','cancel','print')),
  comment TEXT,
  actor_profile_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_username TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.document_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type TEXT NOT NULL,
  entity_id UUID,
  reference_number TEXT,
  action TEXT NOT NULL,
  actor_profile_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_username TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Strict Row Level Security (RLS)
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_sequences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_template_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.legal_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.legal_document_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contract_clauses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contract_clause_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_contracts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contract_selected_clauses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.disbursement_vouchers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_account_statements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_audit_logs ENABLE ROW LEVEL SECURITY;

-- Financial tables restricted strictly to SUPER_ADMIN, DIRECTOR, ADMIN, ACCOUNTANT
CREATE POLICY financial_receipts_access ON public.receipts
  FOR ALL USING (public.has_any_role(ARRAY['SUPER_ADMIN','DIRECTOR','ADMIN','ACCOUNTANT']::text[]));
CREATE POLICY financial_disbursements_access ON public.disbursement_vouchers
  FOR ALL USING (public.has_any_role(ARRAY['SUPER_ADMIN','DIRECTOR','ADMIN','ACCOUNTANT']::text[]));
CREATE POLICY financial_transactions_access ON public.client_transactions
  FOR ALL USING (public.has_any_role(ARRAY['SUPER_ADMIN','DIRECTOR','ADMIN','ACCOUNTANT']::text[]));
CREATE POLICY financial_statements_access ON public.client_account_statements
  FOR ALL USING (public.has_any_role(ARRAY['SUPER_ADMIN','DIRECTOR','ADMIN','ACCOUNTANT']::text[]));

-- Legal documents & contracts restricted to authorized legal/management roles (no EDITOR financial leakage)
CREATE POLICY legal_documents_access ON public.legal_documents
  FOR ALL USING (public.has_any_role(ARRAY['SUPER_ADMIN','DIRECTOR','ADMIN','LAWYER']::text[]));
CREATE POLICY client_contracts_access ON public.client_contracts
  FOR ALL USING (public.has_any_role(ARRAY['SUPER_ADMIN','DIRECTOR','ADMIN','LAWYER','ACCOUNTANT']::text[]));
CREATE POLICY clients_access ON public.clients
  FOR ALL USING (public.has_any_role(ARRAY['SUPER_ADMIN','DIRECTOR','ADMIN','LAWYER','ACCOUNTANT']::text[]));

-- Templates & Clause Library managed by authorized roles
CREATE POLICY doc_templates_access ON public.document_templates
  FOR ALL USING (public.has_any_role(ARRAY['SUPER_ADMIN','DIRECTOR','ADMIN','LAWYER','ACCOUNTANT','EDITOR']::text[]));
CREATE POLICY contract_clauses_access ON public.contract_clauses
  FOR ALL USING (public.has_any_role(ARRAY['SUPER_ADMIN','DIRECTOR','ADMIN','LAWYER','EDITOR']::text[]));

-- Private Document Attachments & Audit Logs
CREATE POLICY doc_attachments_access ON public.document_attachments
  FOR ALL USING (public.has_any_role(ARRAY['SUPER_ADMIN','DIRECTOR','ADMIN','LAWYER','ACCOUNTANT']::text[]));
CREATE POLICY doc_audit_read ON public.document_audit_logs
  FOR SELECT USING (public.has_any_role(ARRAY['SUPER_ADMIN','DIRECTOR']::text[]));

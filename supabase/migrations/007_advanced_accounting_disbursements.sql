-- =============================================================================
-- LAW HAMMER — 007 Advanced Accounting, Non-Client Disbursements & Recurring Expenses
-- Additive migration preserving all prior tables, data, and RLS controls.
-- =============================================================================

-- 1. Expense Categories (office, company, client, case — editable by admin/accountant)
CREATE TABLE IF NOT EXISTS public.expense_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name_ar TEXT NOT NULL,
  name_en TEXT NOT NULL DEFAULT '',
  accounting_bucket TEXT NOT NULL CHECK (accounting_bucket IN ('firm_operating', 'client_billable')),
  requires_client_or_case BOOLEAN NOT NULL DEFAULT FALSE,
  description_ar TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Expense Types (sub-types under each category)
CREATE TABLE IF NOT EXISTS public.expense_types (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id UUID NOT NULL REFERENCES public.expense_categories(id) ON DELETE RESTRICT,
  code TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  name_en TEXT NOT NULL DEFAULT '',
  default_nature TEXT NOT NULL DEFAULT 'variable' CHECK (default_nature IN ('fixed', 'variable')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (category_id, code)
);

-- 3. Expense Cost Centers
CREATE TABLE IF NOT EXISTS public.expense_centers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name_ar TEXT NOT NULL,
  name_en TEXT NOT NULL DEFAULT '',
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Recurring Expenses (NEVER auto-posts a paid transaction; generates alert / pending request only)
CREATE TABLE IF NOT EXISTS public.recurring_expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  expense_name TEXT NOT NULL,
  category_id UUID NOT NULL REFERENCES public.expense_categories(id) ON DELETE RESTRICT,
  expense_type_id UUID REFERENCES public.expense_types(id) ON DELETE SET NULL,
  cost_center_id UUID REFERENCES public.expense_centers(id) ON DELETE SET NULL,
  expense_nature TEXT NOT NULL DEFAULT 'fixed' CHECK (expense_nature IN ('fixed', 'variable')),
  expected_amount NUMERIC(15, 2) NOT NULL CHECK (expected_amount > 0),
  currency TEXT NOT NULL DEFAULT 'IQD' CHECK (currency IN ('IQD', 'USD')),
  beneficiary_name TEXT NOT NULL,
  financial_account TEXT,
  interval_type TEXT NOT NULL DEFAULT 'monthly' CHECK (interval_type IN ('monthly', 'quarterly', 'yearly', 'custom_days')),
  custom_interval_days INTEGER,
  next_due_date DATE NOT NULL,
  alert_days_before INTEGER NOT NULL DEFAULT 7,
  assigned_to_profile_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  notes TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Evolve disbursement_vouchers: allow NULL client_id for Office/Company expenses + new accounting fields
ALTER TABLE public.disbursement_vouchers ALTER COLUMN client_id DROP NOT NULL;
ALTER TABLE public.disbursement_vouchers ADD COLUMN IF NOT EXISTS expense_category_id UUID REFERENCES public.expense_categories(id) ON DELETE SET NULL;
ALTER TABLE public.disbursement_vouchers ADD COLUMN IF NOT EXISTS expense_type_id UUID REFERENCES public.expense_types(id) ON DELETE SET NULL;
ALTER TABLE public.disbursement_vouchers ADD COLUMN IF NOT EXISTS cost_center_id UUID REFERENCES public.expense_centers(id) ON DELETE SET NULL;
ALTER TABLE public.disbursement_vouchers ADD COLUMN IF NOT EXISTS expense_nature TEXT NOT NULL DEFAULT 'variable' CHECK (expense_nature IN ('fixed', 'variable'));
ALTER TABLE public.disbursement_vouchers ADD COLUMN IF NOT EXISTS beneficiary_entity TEXT;
ALTER TABLE public.disbursement_vouchers ADD COLUMN IF NOT EXISTS beneficiary_phone TEXT;
ALTER TABLE public.disbursement_vouchers ADD COLUMN IF NOT EXISTS payment_account TEXT;
ALTER TABLE public.disbursement_vouchers ADD COLUMN IF NOT EXISTS invoice_number TEXT;
ALTER TABLE public.disbursement_vouchers ADD COLUMN IF NOT EXISTS internal_notes TEXT;
ALTER TABLE public.disbursement_vouchers ADD COLUMN IF NOT EXISTS recurring_expense_id UUID REFERENCES public.recurring_expenses(id) ON DELETE SET NULL;
ALTER TABLE public.disbursement_vouchers ADD COLUMN IF NOT EXISTS idempotency_key TEXT UNIQUE;
ALTER TABLE public.disbursement_vouchers ADD COLUMN IF NOT EXISTS rejected_reason TEXT;
ALTER TABLE public.disbursement_vouchers ADD COLUMN IF NOT EXISTS paid_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.disbursement_vouchers ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ;
ALTER TABLE public.disbursement_vouchers ADD COLUMN IF NOT EXISTS reversed_from_id UUID REFERENCES public.disbursement_vouchers(id) ON DELETE SET NULL;

-- Expand allowed payment methods to include 'cheque' and statuses to include 'pending_approval' & 'rejected'
ALTER TABLE public.disbursement_vouchers DROP CONSTRAINT IF EXISTS disbursement_vouchers_payment_method_check;
ALTER TABLE public.disbursement_vouchers ADD CONSTRAINT disbursement_vouchers_payment_method_check
  CHECK (payment_method IN ('cash', 'bank_transfer', 'cheque', 'electronic', 'other'));

ALTER TABLE public.disbursement_vouchers DROP CONSTRAINT IF EXISTS disbursement_vouchers_status_check;
ALTER TABLE public.disbursement_vouchers ADD CONSTRAINT disbursement_vouchers_status_check
  CHECK (status IN ('draft', 'pending_approval', 'reviewed', 'approved', 'paid', 'rejected', 'cancelled', 'reversed'));

ALTER TABLE public.receipts DROP CONSTRAINT IF EXISTS receipts_payment_method_check;
ALTER TABLE public.receipts ADD CONSTRAINT receipts_payment_method_check
  CHECK (payment_method IN ('cash', 'bank_transfer', 'cheque', 'electronic', 'other'));

-- 6. Dedicated Disbursement Attachments
CREATE TABLE IF NOT EXISTS public.disbursement_attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  disbursement_id UUID NOT NULL REFERENCES public.disbursement_vouchers(id) ON DELETE CASCADE,
  attachment_kind TEXT NOT NULL DEFAULT 'supporting' CHECK (attachment_kind IN ('gov_receipt', 'invoice', 'supporting', 'signed_voucher')),
  storage_bucket TEXT NOT NULL DEFAULT 'private-legal-documents',
  storage_path TEXT NOT NULL,
  original_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  uploaded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Expense Approvals History
CREATE TABLE IF NOT EXISTS public.expense_approvals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  disbursement_id UUID NOT NULL REFERENCES public.disbursement_vouchers(id) ON DELETE CASCADE,
  from_status TEXT,
  to_status TEXT NOT NULL,
  decision TEXT NOT NULL CHECK (decision IN ('submit', 'review', 'approve', 'pay', 'reject', 'cancel', 'reverse')),
  comment TEXT,
  actor_profile_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_username TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Expense Transactions Ledger (posted ONLY when disbursement reaches 'paid')
CREATE TABLE IF NOT EXISTS public.expense_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  disbursement_id UUID NOT NULL REFERENCES public.disbursement_vouchers(id) ON DELETE RESTRICT,
  voucher_number TEXT NOT NULL,
  accounting_bucket TEXT NOT NULL CHECK (accounting_bucket IN ('firm_operating', 'client_billable')),
  category_code TEXT NOT NULL,
  expense_nature TEXT NOT NULL CHECK (expense_nature IN ('fixed', 'variable')),
  cost_center_id UUID REFERENCES public.expense_centers(id) ON DELETE SET NULL,
  client_id UUID REFERENCES public.clients(id) ON DELETE SET NULL,
  case_id UUID REFERENCES public.legal_cases(id) ON DELETE SET NULL,
  entry_type TEXT NOT NULL CHECK (entry_type IN ('disbursement_paid', 'reversal')),
  transaction_date DATE NOT NULL,
  amount NUMERIC(15, 2) NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL DEFAULT 'IQD' CHECK (currency IN ('IQD', 'USD')),
  description TEXT NOT NULL,
  posted_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_disb_cat_status ON public.disbursement_vouchers (expense_category_id, status, disbursement_date);
CREATE INDEX IF NOT EXISTS idx_exp_tx_date_bucket ON public.expense_transactions (transaction_date, accounting_bucket, expense_nature);
CREATE INDEX IF NOT EXISTS idx_recurring_due ON public.recurring_expenses (next_due_date, is_active);

-- 9. Enable Strict Row Level Security (RLS)
ALTER TABLE public.expense_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expense_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expense_centers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recurring_expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.disbursement_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expense_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expense_transactions ENABLE ROW LEVEL SECURITY;

-- Financial staff (SUPER_ADMIN, DIRECTOR, ACCOUNTANT) manage accounting tables
CREATE POLICY "accounting_categories_read" ON public.expense_categories FOR SELECT USING (
  public.has_role(auth.uid(), 'SUPER_ADMIN') OR public.has_role(auth.uid(), 'DIRECTOR') OR
  public.has_role(auth.uid(), 'ADMIN') OR public.has_role(auth.uid(), 'ACCOUNTANT') OR public.has_role(auth.uid(), 'LAWYER')
);
CREATE POLICY "accounting_categories_write" ON public.expense_categories FOR ALL USING (
  public.has_role(auth.uid(), 'SUPER_ADMIN') OR public.has_role(auth.uid(), 'DIRECTOR') OR public.has_role(auth.uid(), 'ACCOUNTANT')
);
CREATE POLICY "accounting_types_read" ON public.expense_types FOR SELECT USING (
  public.has_role(auth.uid(), 'SUPER_ADMIN') OR public.has_role(auth.uid(), 'DIRECTOR') OR
  public.has_role(auth.uid(), 'ADMIN') OR public.has_role(auth.uid(), 'ACCOUNTANT') OR public.has_role(auth.uid(), 'LAWYER')
);
CREATE POLICY "accounting_types_write" ON public.expense_types FOR ALL USING (
  public.has_role(auth.uid(), 'SUPER_ADMIN') OR public.has_role(auth.uid(), 'DIRECTOR') OR public.has_role(auth.uid(), 'ACCOUNTANT')
);
CREATE POLICY "accounting_centers_read" ON public.expense_centers FOR SELECT USING (
  public.has_role(auth.uid(), 'SUPER_ADMIN') OR public.has_role(auth.uid(), 'DIRECTOR') OR
  public.has_role(auth.uid(), 'ADMIN') OR public.has_role(auth.uid(), 'ACCOUNTANT') OR public.has_role(auth.uid(), 'LAWYER')
);
CREATE POLICY "accounting_centers_write" ON public.expense_centers FOR ALL USING (
  public.has_role(auth.uid(), 'SUPER_ADMIN') OR public.has_role(auth.uid(), 'DIRECTOR') OR public.has_role(auth.uid(), 'ACCOUNTANT')
);
CREATE POLICY "recurring_expenses_finance" ON public.recurring_expenses FOR ALL USING (
  public.has_role(auth.uid(), 'SUPER_ADMIN') OR public.has_role(auth.uid(), 'DIRECTOR') OR public.has_role(auth.uid(), 'ACCOUNTANT')
);
CREATE POLICY "expense_tx_finance_read" ON public.expense_transactions FOR SELECT USING (
  public.has_role(auth.uid(), 'SUPER_ADMIN') OR public.has_role(auth.uid(), 'DIRECTOR') OR public.has_role(auth.uid(), 'ACCOUNTANT')
);
CREATE POLICY "expense_approvals_finance_read" ON public.expense_approvals FOR SELECT USING (
  public.has_role(auth.uid(), 'SUPER_ADMIN') OR public.has_role(auth.uid(), 'DIRECTOR') OR public.has_role(auth.uid(), 'ACCOUNTANT')
);
CREATE POLICY "disb_attachments_access" ON public.disbursement_attachments FOR ALL USING (
  public.has_role(auth.uid(), 'SUPER_ADMIN') OR public.has_role(auth.uid(), 'DIRECTOR') OR
  public.has_role(auth.uid(), 'ADMIN') OR public.has_role(auth.uid(), 'ACCOUNTANT') OR public.has_role(auth.uid(), 'LAWYER')
);

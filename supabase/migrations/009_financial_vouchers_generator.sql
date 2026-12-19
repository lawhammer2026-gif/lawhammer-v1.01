-- =========================================================================
-- LAW HAMMER CO. — MIGRATION 009: OFFICIAL RECEIPT & PAYMENT VOUCHER GENERATOR
-- Reuses existing receipts & disbursement_vouchers tables (ZERO duplication!)
-- Adds nullable client_id on receipts for ad-hoc payer entry, normalized
-- voucher_line_items for multi-row receipts/payments, and PDF archive links.
-- =========================================================================

-- 1. Extend public.receipts
ALTER TABLE public.receipts ALTER COLUMN client_id DROP NOT NULL;

ALTER TABLE public.receipts
  ADD COLUMN IF NOT EXISTS payer_name TEXT,
  ADD COLUMN IF NOT EXISTS payer_type TEXT CHECK (payer_type IN ('company','office','individual','organization')),
  ADD COLUMN IF NOT EXISTS payer_phone TEXT,
  ADD COLUMN IF NOT EXISTS request_reference TEXT,
  ADD COLUMN IF NOT EXISTS payment_account TEXT,
  ADD COLUMN IF NOT EXISTS notes TEXT,
  ADD COLUMN IF NOT EXISTS has_line_items BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS subtotal NUMERIC(18, 2),
  ADD COLUMN IF NOT EXISTS discount_amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS additional_charges NUMERIC(18, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS pdf_attachment_id UUID;

ALTER TABLE public.receipts DROP CONSTRAINT IF EXISTS receipts_status_check;
ALTER TABLE public.receipts
  ADD CONSTRAINT receipts_status_check
  CHECK (status IN ('draft','pending_approval','reviewed','approved','issued','reversed','cancelled'));

-- 2. Extend public.disbursement_vouchers
ALTER TABLE public.disbursement_vouchers
  ADD COLUMN IF NOT EXISTS beneficiary_type TEXT CHECK (beneficiary_type IN ('company','office','individual','organization')),
  ADD COLUMN IF NOT EXISTS request_reference TEXT,
  ADD COLUMN IF NOT EXISTS has_line_items BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS subtotal NUMERIC(18, 2),
  ADD COLUMN IF NOT EXISTS discount_amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS additional_charges NUMERIC(18, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS pdf_attachment_id UUID;

ALTER TABLE public.disbursement_vouchers DROP CONSTRAINT IF EXISTS disbursement_vouchers_status_check;
ALTER TABLE public.disbursement_vouchers
  ADD CONSTRAINT disbursement_vouchers_status_check
  CHECK (status IN ('draft','pending_approval','reviewed','approved','issued','paid','rejected','reversed','cancelled'));

-- 3. Normalized line items shared by BOTH Receipt & Payment Vouchers
CREATE TABLE IF NOT EXISTS public.voucher_line_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  voucher_type TEXT NOT NULL CHECK (voucher_type IN ('receipt','payment')),
  voucher_id UUID NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  item_name TEXT NOT NULL,
  description TEXT,
  use_quantity BOOLEAN NOT NULL DEFAULT true,
  quantity NUMERIC(14, 3) NOT NULL DEFAULT 1 CHECK (quantity >= 0),
  unit_price NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
  line_total NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (line_total >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_voucher_items_lookup ON public.voucher_line_items(voucher_type, voucher_id, sort_order);

-- 4. Strict RLS Policies (no public access to financial vouchers or line items)
ALTER TABLE public.voucher_line_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "voucher_items_select_staff" ON public.voucher_line_items;
CREATE POLICY "voucher_items_select_staff" ON public.voucher_line_items
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.role IN ('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'ACCOUNTANT', 'LAWYER')
    )
  );

DROP POLICY IF EXISTS "voucher_items_write_staff" ON public.voucher_line_items;
CREATE POLICY "voucher_items_write_staff" ON public.voucher_line_items
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.role IN ('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'ACCOUNTANT', 'LAWYER')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.role IN ('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'ACCOUNTANT', 'LAWYER')
    )
  );

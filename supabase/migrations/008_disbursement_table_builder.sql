-- =========================================================================
-- LAW HAMMER CO. — MIGRATION 008: DYNAMIC DISBURSEMENT TABLE BUILDER
-- Normalized structured persistence for interactive disbursement schedules
-- (Zero HTML-only storage; totals strictly recalculated & validated)
-- =========================================================================

CREATE TABLE IF NOT EXISTS public.disbursement_tables (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL UNIQUE REFERENCES public.legal_documents(id) ON DELETE CASCADE,
  table_title TEXT NOT NULL DEFAULT 'جدول بنود الصرف – Disbursement Items Table',
  currency TEXT NOT NULL DEFAULT 'IQD' CHECK (currency IN ('IQD', 'USD')),
  subtotal NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
  discount_amount NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  additional_charges NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (additional_charges >= 0),
  final_total NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (final_total >= 0),
  notes TEXT,
  settings_json JSONB NOT NULL DEFAULT '{
    "showQuantity": true,
    "showUnitPrice": true,
    "showDetails": true,
    "showLineTotal": true,
    "showAmountInWords": true
  }'::jsonb,
  updated_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.disbursement_table_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES public.legal_documents(id) ON DELETE CASCADE,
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

CREATE INDEX IF NOT EXISTS idx_disb_tables_doc_id ON public.disbursement_tables(document_id);
CREATE INDEX IF NOT EXISTS idx_disb_table_items_doc_sort ON public.disbursement_table_items(document_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_disb_table_items_name ON public.disbursement_table_items(item_name);

-- Row Level Security (mirrors legal_documents RBAC roles)
ALTER TABLE public.disbursement_tables ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.disbursement_table_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "disb_tables_select_staff" ON public.disbursement_tables;
CREATE POLICY "disb_tables_select_staff" ON public.disbursement_tables
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.role IN ('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'ACCOUNTANT', 'LAWYER')
    )
  );

DROP POLICY IF EXISTS "disb_tables_write_staff" ON public.disbursement_tables;
CREATE POLICY "disb_tables_write_staff" ON public.disbursement_tables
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

DROP POLICY IF EXISTS "disb_table_items_select_staff" ON public.disbursement_table_items;
CREATE POLICY "disb_table_items_select_staff" ON public.disbursement_table_items
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.role IN ('SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'ACCOUNTANT', 'LAWYER')
    )
  );

DROP POLICY IF EXISTS "disb_table_items_write_staff" ON public.disbursement_table_items;
CREATE POLICY "disb_table_items_write_staff" ON public.disbursement_table_items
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

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileCheck2,
  FileDown,
  FileUp,
  History,
  ListFilter,
  Lock,
  Plus,
  Printer,
  Receipt,
  Search,
  Settings2,
  ShieldCheck,
  Table2,
  Wallet,
  X,
} from 'lucide-react';
import {
  amountToArabicWords,
  amountToEnglishWords,
  formatMoney,
  type CurrencyCode,
} from '../../lib/documents';
import type { ExtendedPaymentMethod } from '../../lib/accounting';
import type { UserRole } from '../../lib/domain';
import {
  DEFAULT_DISBURSEMENT_TABLE_SETTINGS,
  computeDisbursementTable,
  createEmptyRow,
  validateDisbursementTable,
  type DisbursementTableRowInput,
  type DisbursementTableSettings,
} from '../../lib/disbursementTable';
import {
  PARTY_TYPE_LABELS,
  UNIFIED_VOUCHER_STATUS_LABELS,
  VOUCHER_PAYMENT_METHOD_LABELS,
  canApproveVoucher,
  canCancelOrReverseVoucher,
  canIssueVoucher,
  canMarkPaymentVoucherPaid,
  isVoucherLocked,
  type PartyType,
  type UnifiedVoucherStatus,
  type VoucherType,
} from '../../lib/vouchers';
import { DisbursementItemsTableBuilder } from '../documents/DisbursementItemsTableBuilder';
import {
  OfficialVoucherA4Preview,
  type OfficialVoucherPreviewData,
} from './OfficialVoucherA4Preview';

interface FinancialVouchersModuleProps {
  authToken: string;
  userRole: UserRole;
  isEn: boolean;
  onRefreshParent?: () => void;
  onNotify: (msg: string) => void;
}

type ViewMode = 'list' | 'receipt' | 'payment';

const STATUS_BADGE_CLASSES: Record<string, string> = {
  draft: 'border-white/20 bg-white/10 text-[#E8E6E1]',
  pending_approval: 'border-amber-400/40 bg-amber-950/60 text-amber-200',
  reviewed: 'border-sky-400/40 bg-sky-950/60 text-sky-200',
  approved: 'border-emerald-400/40 bg-emerald-950/60 text-emerald-200',
  issued: 'border-[#B89A62]/60 bg-[#B89A62]/20 text-[#F5E7C6]',
  paid: 'border-emerald-400/60 bg-emerald-900/60 text-emerald-100',
  rejected: 'border-red-400/40 bg-red-950/60 text-red-200',
  cancelled: 'border-red-400/50 bg-red-950/70 text-red-200',
  reversed: 'border-orange-400/50 bg-orange-950/70 text-orange-200',
};

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export const FinancialVouchersModule: React.FC<FinancialVouchersModuleProps> = ({
  authToken,
  userRole,
  isEn,
  onRefreshParent,
  onNotify,
}) => {
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [lookups, setLookups] = useState<{
    receiptReasons: any[];
    expenseCategories: any[];
    expenseTypes: any[];
    costCenters: any[];
    clients: any[];
    contracts: any[];
    cases: any[];
  }>({
    receiptReasons: [],
    expenseCategories: [],
    expenseTypes: [],
    costCenters: [],
    clients: [],
    contracts: [],
    cases: [],
  });

  const [vouchers, setVouchers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  // Editable Receipt Reasons manager panel (SUPER_ADMIN / DIRECTOR / ADMIN)
  const canManageLookups = ['SUPER_ADMIN', 'DIRECTOR', 'ADMIN'].includes(userRole);
  const [showReasonsPanel, setShowReasonsPanel] = useState(false);
  const [newReasonAr, setNewReasonAr] = useState('');
  const [newReasonEn, setNewReasonEn] = useState('');
  const [newReasonBucket, setNewReasonBucket] = useState<'firm_fee' | 'client_trust_fund'>('firm_fee');

  // List filters
  const [filters, setFilters] = useState({
    q: '',
    type: 'all',
    status: 'all',
    payment_method: 'all',
    category: 'all',
    currency: 'all',
    fromDate: '',
    toDate: '',
    minAmount: '',
    maxAmount: '',
    staff: '',
  });

  // Active voucher being edited/viewed
  const [activeVoucher, setActiveVoucher] = useState<any | null>(null);
  const [actionReason, setActionReason] = useState('');
  const [uploadingFile, setUploadingFile] = useState(false);

  // Audit / Details Modal
  const [auditModal, setAuditModal] = useState<{
    voucher: any;
    approvals: any[];
    auditLogs: any[];
  } | null>(null);

  // Shared composer form state
  const [receiptForm, setReceiptForm] = useState({
    issue_date: todayIso(),
    client_id: '',
    payer_name: '',
    payer_type: 'individual' as PartyType,
    payer_phone: '',
    currency: 'IQD' as CurrencyCode,
    amount: '',
    use_line_items: false,
    receipt_reason: 'أتعاب استشارة قانونية',
    fund_bucket: 'firm_fee' as 'firm_fee' | 'client_trust_fund',
    payment_method: 'cash' as ExtendedPaymentMethod,
    payment_account: '',
    contract_id: '',
    case_id: '',
    request_reference: '',
    previous_balance: '',
    received_by_name: '',
    accountant_name: '',
    description: '',
    notes: '',
    language: isEn ? ('en' as const) : ('ar' as const),
    use_letterhead: true,
  });

  const [paymentForm, setPaymentForm] = useState({
    disbursement_date: todayIso(),
    beneficiary_name: '',
    beneficiary_type: 'company' as PartyType,
    beneficiary_phone: '',
    expense_category_code: 'office',
    expense_type_id: '',
    expense_type: '',
    expense_nature: 'variable' as 'fixed' | 'variable',
    cost_center_id: '',
    currency: 'IQD' as CurrencyCode,
    amount: '',
    use_line_items: false,
    payment_method: 'cash' as ExtendedPaymentMethod,
    payment_account: '',
    invoice_number: '',
    executed_by_name: '',
    client_id: '',
    contract_id: '',
    case_id: '',
    request_reference: '',
    description: '',
    notes: '',
    language: isEn ? ('en' as const) : ('ar' as const),
    use_letterhead: true,
  });

  // Shared optional multi-row line items builder state
  const [lineItems, setLineItems] = useState<DisbursementTableRowInput[]>(() => [createEmptyRow()]);
  const [tableSettings, setTableSettings] = useState<DisbursementTableSettings>(() => ({
    ...DEFAULT_DISBURSEMENT_TABLE_SETTINGS,
  }));

  const authHeaders = useMemo(
    () => ({ Authorization: `Bearer ${authToken}`, 'Content-Type': 'application/json' }),
    [authToken]
  );

  const loadLookups = useCallback(async () => {
    const res = await fetch('/api/admin/vouchers/lookups', {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.ok) {
      const data = await res.json();
      setLookups(data);
    }
  }, [authToken]);

  const loadVouchers = useCallback(
    async (customFilters = filters) => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        Object.entries(customFilters).forEach(([k, v]) => {
          if (v && v !== 'all') params.set(k, v);
        });
        const res = await fetch(`/api/admin/vouchers?${params.toString()}`, {
          headers: { Authorization: `Bearer ${authToken}` },
        });
        if (res.ok) {
          const data = await res.json();
          setVouchers(Array.isArray(data.vouchers) ? data.vouchers : []);
        }
      } finally {
        setLoading(false);
      }
    },
    [authToken, filters]
  );

  useEffect(() => {
    void loadLookups();
    void loadVouchers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadLookups]);

  const resetToNewReceipt = () => {
    setActiveVoucher(null);
    setActionReason('');
    setErr('');
    setLineItems([createEmptyRow()]);
    setTableSettings({ ...DEFAULT_DISBURSEMENT_TABLE_SETTINGS, currency: 'IQD' });
    setReceiptForm({
      issue_date: todayIso(),
      client_id: '',
      payer_name: '',
      payer_type: 'individual',
      payer_phone: '',
      currency: 'IQD',
      amount: '',
      use_line_items: false,
      receipt_reason: lookups.receiptReasons[0]?.label_ar || 'أتعاب استشارة قانونية',
      fund_bucket: (lookups.receiptReasons[0]?.fund_bucket as 'firm_fee' | 'client_trust_fund') || 'firm_fee',
      payment_method: 'cash',
      payment_account: '',
      contract_id: '',
      case_id: '',
      request_reference: '',
      previous_balance: '',
      received_by_name: '',
      accountant_name: '',
      description: '',
      notes: '',
      language: isEn ? 'en' : 'ar',
      use_letterhead: true,
    });
    setViewMode('receipt');
  };

  const resetToNewPayment = () => {
    setActiveVoucher(null);
    setActionReason('');
    setErr('');
    setLineItems([createEmptyRow()]);
    setTableSettings({ ...DEFAULT_DISBURSEMENT_TABLE_SETTINGS, currency: 'IQD' });
    setPaymentForm({
      disbursement_date: todayIso(),
      beneficiary_name: '',
      beneficiary_type: 'company',
      beneficiary_phone: '',
      expense_category_code: 'office',
      expense_type_id: '',
      expense_type: '',
      expense_nature: 'variable',
      cost_center_id: '',
      currency: 'IQD',
      amount: '',
      use_line_items: false,
      payment_method: 'cash',
      payment_account: '',
      invoice_number: '',
      executed_by_name: '',
      client_id: '',
      contract_id: '',
      case_id: '',
      request_reference: '',
      description: '',
      notes: '',
      language: isEn ? 'en' : 'ar',
      use_letterhead: true,
    });
    setViewMode('payment');
  };

  const hydrateLineItemsFromVoucher = (v: any) => {
    const items = Array.isArray(v.lineItems) ? v.lineItems : [];
    if (items.length > 0) {
      setLineItems(
        items.map((row: any) => ({
          id: row.id || createEmptyRow().id,
          itemName: row.item_name || row.itemName || '',
          description: row.description || '',
          useQuantity: row.use_quantity !== 0 && row.useQuantity !== false,
          quantity: row.quantity ?? 1,
          unitPrice: row.unit_price ?? row.unitPrice ?? 0,
        }))
      );
    } else {
      setLineItems([createEmptyRow()]);
    }
    setTableSettings({
      ...DEFAULT_DISBURSEMENT_TABLE_SETTINGS,
      currency: v.currency === 'USD' ? 'USD' : 'IQD',
      discountAmount: v.discount_amount ?? 0,
      additionalCharges: v.additional_charges ?? 0,
    });
  };

  const openExistingVoucher = (v: any) => {
    setActiveVoucher(v);
    setActionReason('');
    setErr('');
    hydrateLineItemsFromVoucher(v);

    if (v.voucherType === 'receipt') {
      setReceiptForm({
        issue_date: v.issue_date || todayIso(),
        client_id: v.client_id || '',
        payer_name: v.payer_name || v.client_name || '',
        payer_type: (v.payer_type || 'individual') as PartyType,
        payer_phone: v.payer_phone || '',
        currency: v.currency === 'USD' ? 'USD' : 'IQD',
        amount: String(v.amount ?? ''),
        use_line_items: Boolean(v.has_line_items),
        receipt_reason: v.receipt_reason || '',
        fund_bucket: v.fund_bucket === 'client_trust_fund' ? 'client_trust_fund' : 'firm_fee',
        payment_method: (v.payment_method || 'cash') as ExtendedPaymentMethod,
        payment_account: v.payment_account || '',
        contract_id: v.contract_id || '',
        case_id: v.case_id || '',
        request_reference: v.request_reference || '',
        previous_balance: String(v.previous_balance ?? ''),
        received_by_name: v.received_by_name || '',
        accountant_name: v.accountant_name || '',
        description: v.description || '',
        notes: v.notes || '',
        language: v.language === 'en' ? 'en' : 'ar',
        use_letterhead: v.use_letterhead !== 0,
      });
      setViewMode('receipt');
    } else {
      setPaymentForm({
        disbursement_date: v.disbursement_date || todayIso(),
        beneficiary_name: v.beneficiary_name || '',
        beneficiary_type: (v.beneficiary_type || 'company') as PartyType,
        beneficiary_phone: v.beneficiary_phone || '',
        expense_category_code: v.expense_category_code || 'office',
        expense_type_id: v.expense_type_id || '',
        expense_type: v.expense_type || '',
        expense_nature: v.expense_nature === 'fixed' ? 'fixed' : 'variable',
        cost_center_id: v.cost_center_id || '',
        currency: v.currency === 'USD' ? 'USD' : 'IQD',
        amount: String(v.amount ?? ''),
        use_line_items: Boolean(v.has_line_items),
        payment_method: (v.payment_method || 'cash') as ExtendedPaymentMethod,
        payment_account: v.payment_account || '',
        invoice_number: v.invoice_number || '',
        executed_by_name: v.executed_by_name || '',
        client_id: v.client_id || '',
        contract_id: v.contract_id || '',
        case_id: v.case_id || '',
        request_reference: v.request_reference || '',
        description: v.description || '',
        notes: v.internal_notes || '',
        language: v.language === 'en' ? 'en' : 'ar',
        use_letterhead: v.use_letterhead !== 0,
      });
      setViewMode('payment');
    }
  };

  const activeCurrency: CurrencyCode =
    viewMode === 'receipt' ? receiptForm.currency : paymentForm.currency;
  const activeUseLineItems =
    viewMode === 'receipt' ? receiptForm.use_line_items : paymentForm.use_line_items;
  const isLocked = Boolean(activeVoucher && isVoucherLocked(activeVoucher.status));

  // Sync builder currency smoothly when voucher currency changes
  const syncCurrency = (next: CurrencyCode) => {
    setTableSettings((prev) => ({ ...prev, currency: next }));
    if (viewMode === 'receipt') {
      setReceiptForm((prev) => ({ ...prev, currency: next }));
    } else {
      setPaymentForm((prev) => ({ ...prev, currency: next }));
    }
  };

  const computedTable = useMemo(
    () =>
      computeDisbursementTable(lineItems, {
        ...tableSettings,
        currency: activeCurrency,
      }),
    [lineItems, tableSettings, activeCurrency]
  );

  const tableIssues = useMemo(
    () =>
      activeUseLineItems
        ? validateDisbursementTable(
            lineItems,
            { ...tableSettings, currency: activeCurrency },
            { requireNonEmpty: false }
          )
        : [],
    [activeUseLineItems, lineItems, tableSettings, activeCurrency]
  );

  const liveAmount = useMemo(() => {
    if (activeUseLineItems) return computedTable.finalTotal;
    const raw = viewMode === 'receipt' ? receiptForm.amount : paymentForm.amount;
    const num = Number(raw);
    return Number.isFinite(num) && num > 0 ? num : 0;
  }, [activeUseLineItems, computedTable.finalTotal, viewMode, receiptForm.amount, paymentForm.amount]);

  const liveWords = useMemo(() => {
    if (liveAmount <= 0) return '—';
    const lang = viewMode === 'receipt' ? receiptForm.language : paymentForm.language;
    return lang === 'en'
      ? amountToEnglishWords(liveAmount, activeCurrency)
      : amountToArabicWords(liveAmount, activeCurrency);
  }, [liveAmount, activeCurrency, viewMode, receiptForm.language, paymentForm.language]);

  const filteredExpenseTypes = useMemo(() => {
    const selectedCat = lookups.expenseCategories.find(
      (c) => c.code === paymentForm.expense_category_code
    );
    if (!selectedCat) return lookups.expenseTypes;
    const exact = lookups.expenseTypes.filter((t) => t.category_id === selectedCat.id);
    return exact.length > 0 ? exact : lookups.expenseTypes;
  }, [lookups.expenseCategories, lookups.expenseTypes, paymentForm.expense_category_code]);

  // Build preview object for OfficialVoucherA4Preview
  const previewData: OfficialVoucherPreviewData = useMemo(() => {
    if (viewMode === 'receipt') {
      const cli = lookups.clients.find((c) => c.id === receiptForm.client_id);
      const con = lookups.contracts.find((c) => c.id === receiptForm.contract_id);
      const cs = lookups.cases.find((c) => c.id === receiptForm.case_id);
      const prevBal = Number(receiptForm.previous_balance) || activeVoucher?.previous_balance || 0;
      const remBal =
        activeVoucher?.remaining_balance !== undefined
          ? Number(activeVoucher.remaining_balance)
          : Math.max(0, prevBal - liveAmount);
      return {
        voucherType: 'receipt',
        voucherNumber: activeVoucher?.number || null,
        voucherDate: receiptForm.issue_date,
        status: (activeVoucher?.status || 'draft') as UnifiedVoucherStatus,
        language: receiptForm.language,
        useLetterhead: receiptForm.use_letterhead,
        currency: receiptForm.currency,
        amount: liveAmount,
        useLineItems: receiptForm.use_line_items,
        lineItems,
        discountAmount: tableSettings.discountAmount,
        additionalCharges: tableSettings.additionalCharges,
        partyName: receiptForm.payer_name || cli?.full_name || '',
        partyType: receiptForm.payer_type,
        partyPhone: receiptForm.payer_phone || cli?.phone || '',
        paymentMethod: receiptForm.payment_method,
        paymentAccount: receiptForm.payment_account,
        description: receiptForm.description,
        notes: receiptForm.notes,
        reversalReason: activeVoucher?.reversal_reason || null,
        fundBucket: receiptForm.fund_bucket,
        receiptReason: receiptForm.receipt_reason,
        previousBalance: prevBal,
        remainingBalance: remBal,
        receivedByName: receiptForm.received_by_name || activeVoucher?.received_by_name || '',
        accountantName: receiptForm.accountant_name || activeVoucher?.accountant_name || '',
        clientName: cli?.full_name || activeVoucher?.client_name || '',
        contractNumber: con?.contract_number || activeVoucher?.contract_number || '',
        caseTitle: cs?.title || activeVoucher?.case_title || '',
        requestReference: receiptForm.request_reference,
      };
    }

    const cli = lookups.clients.find((c) => c.id === paymentForm.client_id);
    const con = lookups.contracts.find((c) => c.id === paymentForm.contract_id);
    const cs = lookups.cases.find((c) => c.id === paymentForm.case_id);
    const cat = lookups.expenseCategories.find((c) => c.code === paymentForm.expense_category_code);
    const cc = lookups.costCenters.find((c) => c.id === paymentForm.cost_center_id);
    return {
      voucherType: 'payment',
      voucherNumber: activeVoucher?.number || null,
      voucherDate: paymentForm.disbursement_date,
      status: (activeVoucher?.status || 'draft') as UnifiedVoucherStatus,
      language: paymentForm.language,
      useLetterhead: paymentForm.use_letterhead,
      currency: paymentForm.currency,
      amount: liveAmount,
      useLineItems: paymentForm.use_line_items,
      lineItems,
      discountAmount: tableSettings.discountAmount,
      additionalCharges: tableSettings.additionalCharges,
      partyName: paymentForm.beneficiary_name,
      partyType: paymentForm.beneficiary_type,
      partyPhone: paymentForm.beneficiary_phone,
      paymentMethod: paymentForm.payment_method,
      paymentAccount: paymentForm.payment_account,
      description: paymentForm.description,
      notes: paymentForm.notes,
      reversalReason: activeVoucher?.cancel_reason || activeVoucher?.rejected_reason || null,
      expenseCategoryName: cat ? (isEn ? cat.name_en || cat.name_ar : cat.name_ar) : '',
      expenseType: paymentForm.expense_type || activeVoucher?.expense_type || '',
      expenseNature: paymentForm.expense_nature,
      costCenterName: cc ? (isEn ? cc.name_en || cc.name_ar : cc.name_ar) : '',
      invoiceNumber: paymentForm.invoice_number,
      executedByName: paymentForm.executed_by_name || activeVoucher?.executed_by_name || '',
      approvedByName: activeVoucher?.approvedByNameResolved || null,
      clientName: cli?.full_name || activeVoucher?.client_name || '',
      contractNumber: con?.contract_number || activeVoucher?.contract_number || '',
      caseTitle: cs?.title || activeVoucher?.case_title || '',
      requestReference: paymentForm.request_reference,
    };
  }, [
    viewMode,
    receiptForm,
    paymentForm,
    lookups,
    activeVoucher,
    liveAmount,
    lineItems,
    tableSettings.discountAmount,
    tableSettings.additionalCharges,
    isEn,
  ]);

  const handleSaveVoucher = async (submitForApproval: boolean) => {
    setErr('');
    if (activeUseLineItems && tableIssues.length > 0) {
      setErr(isEn ? tableIssues[0].messageEn : tableIssues[0].messageAr);
      return;
    }

    const isReceipt = viewMode === 'receipt';
    const isEdit = Boolean(activeVoucher?.id && activeVoucher.voucherType === viewMode);
    const endpoint = isEdit
      ? `/api/admin/vouchers/${viewMode}/${activeVoucher.id}`
      : isReceipt
      ? '/api/admin/vouchers/receipts'
      : '/api/admin/vouchers/payments';

    const payload = isReceipt
      ? {
          ...receiptForm,
          client_id: receiptForm.client_id || null,
          contract_id: receiptForm.contract_id || null,
          case_id: receiptForm.case_id || null,
          previous_balance: Number(receiptForm.previous_balance) || 0,
          amount: receiptForm.use_line_items ? 0 : receiptForm.amount,
          line_items: receiptForm.use_line_items ? lineItems : [],
          discount_amount: receiptForm.use_line_items ? tableSettings.discountAmount : 0,
          additional_charges: receiptForm.use_line_items ? tableSettings.additionalCharges : 0,
          submit_for_approval: submitForApproval,
        }
      : {
          ...paymentForm,
          client_id: paymentForm.client_id || null,
          contract_id: paymentForm.contract_id || null,
          case_id: paymentForm.case_id || null,
          expense_type_id: paymentForm.expense_type_id || null,
          cost_center_id: paymentForm.cost_center_id || null,
          amount: paymentForm.use_line_items ? 0 : paymentForm.amount,
          line_items: paymentForm.use_line_items ? lineItems : [],
          discount_amount: paymentForm.use_line_items ? tableSettings.discountAmount : 0,
          additional_charges: paymentForm.use_line_items ? tableSettings.additionalCharges : 0,
          internal_notes: paymentForm.notes,
          submit_for_approval: submitForApproval,
        };

    setSaving(true);
    try {
      const res = await fetch(endpoint, {
        method: isEdit ? 'PUT' : 'POST',
        headers: authHeaders,
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setErr(data.error || (isEn ? 'Failed to save voucher.' : 'تعذر حفظ السند المالي.'));
        return;
      }
      setActiveVoucher(data);
      hydrateLineItemsFromVoucher(data);
      onNotify(
        isEdit
          ? isEn
            ? `Voucher ${data.number} updated.`
            : `تم تحديث مسودة السند ${data.number}.`
          : isEn
          ? `Voucher ${data.number} created.`
          : `تم إنشاء السند الرسمي رقم ${data.number} بنجاح.`
      );
      await loadVouchers();
      onRefreshParent?.();
    } finally {
      setSaving(false);
    }
  };

  const handleWorkflow = async (targetStatus: UnifiedVoucherStatus) => {
    if (!activeVoucher?.id) return;
    if (['cancelled', 'reversed', 'rejected'].includes(targetStatus) && actionReason.trim().length < 3) {
      setErr(
        isEn
          ? 'Please enter a documented reason before cancelling, reversing, or rejecting.'
          : 'يرجى كتابة سبب واضح وموثق قبل إلغاء أو عكس أو رفض السند.'
      );
      return;
    }
    setErr('');
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/vouchers/${activeVoucher.voucherType}/${activeVoucher.id}/workflow`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ targetStatus, reason: actionReason.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErr(data.error || (isEn ? 'Workflow action failed.' : 'تعذر تنفيذ إجراء الاعتماد أو الترحيل.'));
        return;
      }
      setActionReason('');
      setActiveVoucher(data);
      onNotify(
        isEn
          ? `Status updated to ${UNIFIED_VOUCHER_STATUS_LABELS[targetStatus]?.en || targetStatus}.`
          : `تم تحديث حالة السند إلى: ${UNIFIED_VOUCHER_STATUS_LABELS[targetStatus]?.ar || targetStatus}`
      );
      await loadVouchers();
      onRefreshParent?.();
    } finally {
      setSaving(false);
    }
  };

  const handleUploadAttachment = async (
    file: File,
    kind: 'supporting' | 'export_pdf'
  ) => {
    if (!activeVoucher?.id) return;
    setUploadingFile(true);
    setErr('');
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('attachment_kind', kind);
      const res = await fetch(
        `/api/admin/vouchers/${activeVoucher.voucherType}/${activeVoucher.id}/attachments`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${authToken}` },
          body: fd,
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setErr(data.error || (isEn ? 'Upload failed.' : 'تعذر رفع المرفق.'));
        return;
      }
      // Refresh voucher details with updated signed URLs
      const detailRes = await fetch(
        `/api/admin/vouchers/${activeVoucher.voucherType}/${activeVoucher.id}`,
        { headers: { Authorization: `Bearer ${authToken}` } }
      );
      if (detailRes.ok) {
        const det = await detailRes.json();
        setActiveVoucher(det.voucher);
      }
      onNotify(
        kind === 'export_pdf'
          ? isEn
            ? 'Final PDF copy archived securely.'
            : 'تمت أرشفة نسخة PDF النهائية في التخزين المحمي.'
          : isEn
          ? 'Supporting attachment uploaded securely.'
          : 'تم رفع المرفق المؤيد وحمايته برابط مؤقت موقّع.'
      );
      await loadVouchers();
    } finally {
      setUploadingFile(false);
    }
  };

  const openAuditHistory = async (v: any) => {
    setErr('');
    const res = await fetch(`/api/admin/vouchers/${v.voucherType}/${v.id}`, {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (!res.ok) {
      setErr(isEn ? 'Could not load voucher history.' : 'تعذر تحميل سجل عمليات السند.');
      return;
    }
    const data = await res.json();
    setAuditModal({
      voucher: data.voucher,
      approvals: data.approvals || [],
      auditLogs: data.auditLogs || [],
    });
  };

  const handleAddReceiptReason = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newReasonAr.trim().length < 2) return;
    const res = await fetch('/api/admin/documents/lookups', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        lookup_group: 'receipt_reason',
        label_ar: newReasonAr.trim(),
        label_en: newReasonEn.trim(),
        fund_bucket: newReasonBucket,
      }),
    });
    if (res.ok) {
      setNewReasonAr('');
      setNewReasonEn('');
      await loadLookups();
      onNotify(isEn ? 'Receipt reason added.' : 'تمت إضافة سبب القبض بنجاح.');
    }
  };

  const handleToggleReason = async (item: any) => {
    const res = await fetch(`/api/admin/documents/lookups/${item.id}`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ is_active: item.is_active ? false : true }),
    });
    if (res.ok) {
      await loadLookups();
    }
  };

  // Summary metrics separated strictly by type and currency
  const summaryStats = useMemo(() => {
    let recCount = 0;
    let payCount = 0;
    let recIqd = 0;
    let recUsd = 0;
    let payIqd = 0;
    let payUsd = 0;
    for (const v of vouchers) {
      const voided = ['cancelled', 'reversed', 'rejected'].includes(v.status);
      if (v.voucherType === 'receipt') {
        recCount++;
        if (!voided) {
          if (v.currency === 'USD') recUsd += Number(v.amount) || 0;
          else recIqd += Number(v.amount) || 0;
        }
      } else {
        payCount++;
        if (!voided) {
          if (v.currency === 'USD') payUsd += Number(v.amount) || 0;
          else payIqd += Number(v.amount) || 0;
        }
      }
    }
    return { recCount, payCount, recIqd, recUsd, payIqd, payUsd };
  }, [vouchers]);

  return (
    <div className="space-y-5" dir={isEn ? 'ltr' : 'rtl'}>
      {/* Section Header & Primary Action Buttons */}
      <div className="lh-no-print rounded-2xl border border-[#B89A62]/35 bg-[#161920] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-[#B89A62]">
              <Banknote className="h-5 w-5" />
              <h3 className="text-base font-bold text-white">
                {isEn ? 'Financial Vouchers Generator' : 'السندات المالية – Financial Vouchers'}
              </h3>
            </div>
            <p className="text-xs text-[#E8E6E1]/70">
              {isEn
                ? 'Issue official receipt vouchers (LH-REC) and payment vouchers (LH-DIS) directly on Law Hammer’s approved A4 letterhead with optional multi-row line items.'
                : 'إصدار سندات القبض الرسمية (LH-REC) وسندات الصرف الرسمية (LH-DIS) مباشرةً على الكليشة المعتمدة للشركة مع ترقيم تسلسلي تلقائي وجدول بنود اختياري.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="btn-vouchers-list"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-[#B89A62] text-[#111318] font-bold'
                  : 'border border-white/15 bg-[#111318] text-[#E8E6E1] hover:border-[#B89A62]'
              }`}
            >
              <ListFilter className="h-3.5 w-3.5" />
              <span>{isEn ? 'Vouchers Register' : 'سجل السندات والبحث'}</span>
            </button>

            <button
              type="button"
              data-testid="btn-create-receipt-voucher"
              onClick={resetToNewReceipt}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold cursor-pointer ${
                viewMode === 'receipt' && !activeVoucher
                  ? 'bg-emerald-500 text-[#0B1215]'
                  : 'border border-emerald-400/40 bg-emerald-950/60 text-emerald-200 hover:bg-emerald-900/70'
              }`}
            >
              <Receipt className="h-3.5 w-3.5" />
              <span>{isEn ? 'Create Receipt Voucher' : 'إنشاء سند قبض'}</span>
            </button>

            <button
              type="button"
              data-testid="btn-create-payment-voucher"
              onClick={resetToNewPayment}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold cursor-pointer ${
                viewMode === 'payment' && !activeVoucher
                  ? 'bg-amber-400 text-[#111318]'
                  : 'border border-amber-400/40 bg-amber-950/60 text-amber-200 hover:bg-amber-900/70'
              }`}
            >
              <Wallet className="h-3.5 w-3.5" />
              <span>{isEn ? 'Create Payment Voucher' : 'إنشاء سند صرف'}</span>
            </button>

            {canManageLookups && (
              <button
                type="button"
                onClick={() => setShowReasonsPanel((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs font-semibold text-[#E8E6E1] hover:border-[#B89A62] cursor-pointer"
              >
                <Settings2 className="h-3.5 w-3.5 text-[#B89A62]" />
                <span>{isEn ? 'Receipt Reasons' : 'إدارة أسباب القبض'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Collapsible Receipt Reasons Management Panel */}
        {showReasonsPanel && canManageLookups && (
          <div className="rounded-xl border border-[#B89A62]/30 bg-[#111318] p-4 space-y-3 text-xs">
            <h4 className="font-bold text-[#B89A62]">
              {isEn ? 'Manage Receipt Reasons (Editable Lookup)' : 'إدارة أسباب القبض القابلة للتعديل'}
            </h4>
            <form onSubmit={handleAddReceiptReason} className="grid grid-cols-1 md:grid-cols-4 gap-2">
              <input
                required
                placeholder={isEn ? 'Reason (Arabic)' : 'سبب القبض بالعربية *'}
                value={newReasonAr}
                onChange={(e) => setNewReasonAr(e.target.value)}
                className="rounded-lg border border-white/15 bg-[#161920] px-3 py-2 text-white"
              />
              <input
                placeholder={isEn ? 'Reason (English)' : 'السبب بالإنجليزية (اختياري)'}
                value={newReasonEn}
                onChange={(e) => setNewReasonEn(e.target.value)}
                className="rounded-lg border border-white/15 bg-[#161920] px-3 py-2 text-white"
              />
              <select
                value={newReasonBucket}
                onChange={(e) => setNewReasonBucket(e.target.value as 'firm_fee' | 'client_trust_fund')}
                className="rounded-lg border border-white/15 bg-[#161920] px-3 py-2 text-white"
              >
                <option value="firm_fee">{isEn ? 'Firm Fee Revenue' : 'أتعاب وإيرادات الشركة'}</option>
                <option value="client_trust_fund">{isEn ? 'Client Trust / Gov Deposit' : 'أمانات ورسوم حكومية للعميل'}</option>
              </select>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#B89A62] px-3 py-2 font-bold text-[#111318] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{isEn ? 'Add Reason' : 'إضافة سبب قبض'}</span>
              </button>
            </form>
            <div className="flex flex-wrap gap-2">
              {lookups.receiptReasons.map((item) => (
                <div
                  key={item.id}
                  className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-[#161920] px-2.5 py-1.5"
                >
                  <span className="text-white font-semibold">{isEn && item.label_en ? item.label_en : item.label_ar}</span>
                  <span className="text-[10px] text-[#B89A62]">
                    {item.fund_bucket === 'client_trust_fund'
                      ? isEn ? 'Trust' : 'أمانات'
                      : isEn ? 'Fee' : 'أتعاب'}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleToggleReason(item)}
                    className="text-[10px] text-red-300 hover:underline cursor-pointer"
                  >
                    {isEn ? 'Disable' : 'إيقاف'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {err && (
        <div
          role="alert"
          className="lh-no-print flex items-center gap-2 rounded-xl border border-red-400/40 bg-red-950/60 px-4 py-2.5 text-xs text-red-200"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{err}</span>
        </div>
      )}

      {/* ================================================================= */}
      {/* VIEW 1: SEARCHABLE REGISTER OF ALL RECEIPT & PAYMENT VOUCHERS     */}
      {/* ================================================================= */}
      {viewMode === 'list' && (
        <div className="space-y-4">
          {/* Quick Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="rounded-xl border border-emerald-400/25 bg-[#161920] p-3.5">
              <p className="text-[#E8E6E1]/65">{isEn ? 'Receipt Vouchers' : 'سندات القبض'}</p>
              <p className="mt-1 text-xl font-bold font-mono text-emerald-300 tabular-nums">
                {summaryStats.recCount}
              </p>
              <p className="mt-1 text-[10.5px] font-mono text-[#E8E6E1]/75" dir="ltr">
                {formatMoney(summaryStats.recIqd, 'IQD')}
                {summaryStats.recUsd > 0 ? ` · ${formatMoney(summaryStats.recUsd, 'USD')}` : ''}
              </p>
            </div>
            <div className="rounded-xl border border-amber-400/25 bg-[#161920] p-3.5">
              <p className="text-[#E8E6E1]/65">{isEn ? 'Payment Vouchers' : 'سندات الصرف'}</p>
              <p className="mt-1 text-xl font-bold font-mono text-amber-300 tabular-nums">
                {summaryStats.payCount}
              </p>
              <p className="mt-1 text-[10.5px] font-mono text-[#E8E6E1]/75" dir="ltr">
                {formatMoney(summaryStats.payIqd, 'IQD')}
                {summaryStats.payUsd > 0 ? ` · ${formatMoney(summaryStats.payUsd, 'USD')}` : ''}
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#161920] p-3.5 flex flex-col justify-between">
              <p className="text-[#E8E6E1]/65">{isEn ? 'Quick Action' : 'إجراء سريع'}</p>
              <button
                type="button"
                onClick={resetToNewReceipt}
                className="mt-2 inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600/25 border border-emerald-400/40 px-3 py-2 text-xs font-bold text-emerald-200 hover:bg-emerald-600/40 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{isEn ? 'New Receipt Voucher' : 'سند قبض جديد'}</span>
              </button>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#161920] p-3.5 flex flex-col justify-between">
              <p className="text-[#E8E6E1]/65">{isEn ? 'Quick Action' : 'إجراء سريع'}</p>
              <button
                type="button"
                onClick={resetToNewPayment}
                className="mt-2 inline-flex items-center justify-center gap-1.5 rounded-lg bg-amber-600/25 border border-amber-400/40 px-3 py-2 text-xs font-bold text-amber-200 hover:bg-amber-600/40 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{isEn ? 'New Payment Voucher' : 'سند صرف جديد'}</span>
              </button>
            </div>
          </div>

          {/* Filters Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void loadVouchers(filters);
            }}
            className="rounded-2xl border border-white/10 bg-[#161920] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs"
          >
            <div className="relative lg:col-span-2">
              <Search className="pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#B89A62]" />
              <input
                type="text"
                placeholder={isEn ? 'Search no., party, ref, invoice...' : 'بحث: رقم السند، الاسم، العقد، الفاتورة...'}
                value={filters.q}
                onChange={(e) => setFilters({ ...filters, q: e.target.value })}
                className="w-full rounded-lg border border-white/15 bg-[#111318] ps-8 pe-3 py-2 text-white"
              />
            </div>

            <select
              value={filters.type}
              onChange={(e) => setFilters({ ...filters, type: e.target.value })}
              className="rounded-lg border border-white/15 bg-[#111318] px-2.5 py-2 text-white"
            >
              <option value="all">{isEn ? 'All Types' : 'كل السندات (قبض + صرف)'}</option>
              <option value="receipt">{isEn ? 'Receipt Vouchers' : 'سندات قبض فقط'}</option>
              <option value="payment">{isEn ? 'Payment Vouchers' : 'سندات صرف فقط'}</option>
            </select>

            <select
              value={filters.status}
              onChange={(e) => setFilters({ ...filters, status: e.target.value })}
              className="rounded-lg border border-white/15 bg-[#111318] px-2.5 py-2 text-white"
            >
              <option value="all">{isEn ? 'All Statuses' : 'جميع الحالات'}</option>
              {(Object.keys(UNIFIED_VOUCHER_STATUS_LABELS) as UnifiedVoucherStatus[]).map((st) => (
                <option key={st} value={st}>
                  {isEn ? UNIFIED_VOUCHER_STATUS_LABELS[st].en : UNIFIED_VOUCHER_STATUS_LABELS[st].ar}
                </option>
              ))}
            </select>

            <select
              value={filters.payment_method}
              onChange={(e) => setFilters({ ...filters, payment_method: e.target.value })}
              className="rounded-lg border border-white/15 bg-[#111318] px-2.5 py-2 text-white"
            >
              <option value="all">{isEn ? 'All Methods' : 'كل طرق الدفع'}</option>
              {(Object.keys(VOUCHER_PAYMENT_METHOD_LABELS) as ExtendedPaymentMethod[]).map((m) => (
                <option key={m} value={m}>
                  {isEn ? VOUCHER_PAYMENT_METHOD_LABELS[m].en : VOUCHER_PAYMENT_METHOD_LABELS[m].ar}
                </option>
              ))}
            </select>

            <select
              value={filters.category}
              onChange={(e) => setFilters({ ...filters, category: e.target.value })}
              className="rounded-lg border border-white/15 bg-[#111318] px-2.5 py-2 text-white"
            >
              <option value="all">{isEn ? 'All Categories' : 'كل التصنيفات'}</option>
              {lookups.expenseCategories.map((c) => (
                <option key={c.code} value={c.code}>
                  {isEn ? c.name_en || c.name_ar : c.name_ar}
                </option>
              ))}
            </select>

            <input
              type="date"
              value={filters.fromDate}
              onChange={(e) => setFilters({ ...filters, fromDate: e.target.value })}
              title={isEn ? 'From Date' : 'من تاريخ'}
              className="rounded-lg border border-white/15 bg-[#111318] px-2.5 py-2 text-white"
            />
            <input
              type="date"
              value={filters.toDate}
              onChange={(e) => setFilters({ ...filters, toDate: e.target.value })}
              title={isEn ? 'To Date' : 'إلى تاريخ'}
              className="rounded-lg border border-white/15 bg-[#111318] px-2.5 py-2 text-white"
            />
            <input
              type="number"
              min="0"
              dir="ltr"
              placeholder={isEn ? 'Min Amount' : 'أقل مبلغ'}
              value={filters.minAmount}
              onChange={(e) => setFilters({ ...filters, minAmount: e.target.value })}
              className="rounded-lg border border-white/15 bg-[#111318] px-2.5 py-2 text-white font-mono"
            />
            <input
              type="number"
              min="0"
              dir="ltr"
              placeholder={isEn ? 'Max Amount' : 'أعلى مبلغ'}
              value={filters.maxAmount}
              onChange={(e) => setFilters({ ...filters, maxAmount: e.target.value })}
              className="rounded-lg border border-white/15 bg-[#111318] px-2.5 py-2 text-white font-mono"
            />
            <input
              type="text"
              placeholder={isEn ? 'Staff / Approver' : 'اسم الموظف / المعتمد'}
              value={filters.staff}
              onChange={(e) => setFilters({ ...filters, staff: e.target.value })}
              className="rounded-lg border border-white/15 bg-[#111318] px-2.5 py-2 text-white"
            />

            <button
              type="submit"
              className="rounded-lg bg-[#B89A62] px-4 py-2 font-bold text-[#111318] cursor-pointer"
            >
              {isEn ? 'Apply Filter' : 'تطبيق التصفية'}
            </button>
          </form>

          {/* Results Table */}
          <div className="rounded-2xl border border-white/10 bg-[#161920] overflow-x-auto">
            {loading ? (
              <div className="p-8 text-center text-xs text-[#E8E6E1]/65">
                {isEn ? 'Loading vouchers...' : 'جارٍ تحميل سجل السندات المالية...'}
              </div>
            ) : vouchers.length === 0 ? (
              <div className="p-10 text-center text-xs text-[#E8E6E1]/60 space-y-2">
                <Banknote className="mx-auto h-7 w-7 text-[#B89A62]/60" />
                <p>{isEn ? 'No vouchers match your filters.' : 'لا توجد سندات مالية مطابقة لمعايير البحث الحالية.'}</p>
              </div>
            ) : (
              <table className="w-full min-w-[820px] border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/10 bg-[#111318] text-[#B89A62]">
                    <th className="px-3 py-2.5 text-start font-bold">{isEn ? 'Voucher No.' : 'رقم السند'}</th>
                    <th className="px-3 py-2.5 text-start font-bold">{isEn ? 'Type' : 'النوع'}</th>
                    <th className="px-3 py-2.5 text-start font-bold">{isEn ? 'Date' : 'التاريخ'}</th>
                    <th className="px-3 py-2.5 text-start font-bold">{isEn ? 'Party / Beneficiary' : 'الطرف / المستفيد'}</th>
                    <th className="px-3 py-2.5 text-start font-bold">{isEn ? 'Reason / Category' : 'السبب / التصنيف'}</th>
                    <th className="px-3 py-2.5 text-end font-bold">{isEn ? 'Amount' : 'المبلغ'}</th>
                    <th className="px-3 py-2.5 text-center font-bold">{isEn ? 'Status' : 'الحالة'}</th>
                    <th className="px-3 py-2.5 text-center font-bold">{isEn ? 'Actions' : 'الإجراءات'}</th>
                  </tr>
                </thead>
                <tbody>
                  {vouchers.map((v) => {
                    const st = UNIFIED_VOUCHER_STATUS_LABELS[v.status as UnifiedVoucherStatus] || {
                      ar: v.status,
                      en: v.status,
                    };
                    return (
                      <tr
                        key={`${v.voucherType}-${v.id}`}
                        className="border-b border-white/5 hover:bg-white/[0.03]"
                      >
                        <td className="px-3 py-2.5 font-mono font-bold text-[#F5E7C6]" dir="ltr">
                          {v.number}
                          {v.has_line_items ? (
                            <span className="ms-1.5 inline-flex items-center gap-0.5 rounded bg-[#B89A62]/15 px-1.5 py-0.5 text-[9.5px] font-sans text-[#B89A62]">
                              <Table2 className="h-2.5 w-2.5" />
                              {v.lineItems?.length || 0}
                            </span>
                          ) : null}
                        </td>
                        <td className="px-3 py-2.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10.5px] font-bold ${
                              v.voucherType === 'receipt'
                                ? 'bg-emerald-950/70 text-emerald-300 border border-emerald-400/30'
                                : 'bg-amber-950/70 text-amber-300 border border-amber-400/30'
                            }`}
                          >
                            {v.voucherType === 'receipt'
                              ? isEn ? 'Receipt' : 'سند قبض'
                              : isEn ? 'Payment' : 'سند صرف'}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[#E8E6E1]/80" dir="ltr">
                          {v.date}
                        </td>
                        <td className="px-3 py-2.5 font-semibold text-white">
                          {v.partyName || '—'}
                          {v.client_name && v.client_name !== v.partyName && (
                            <span className="block text-[10px] font-normal text-[#E8E6E1]/60">
                              {v.client_name}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-[#E8E6E1]/80">
                          {v.voucherType === 'receipt'
                            ? v.receipt_reason
                            : v.expense_category_name || v.expense_type}
                        </td>
                        <td className="px-3 py-2.5 text-end font-mono font-bold text-white tabular-nums" dir="ltr">
                          {formatMoney(Number(v.amount) || 0, v.currency === 'USD' ? 'USD' : 'IQD')}
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <span
                            className={`inline-block rounded border px-2 py-0.5 text-[10.5px] font-semibold ${
                              STATUS_BADGE_CLASSES[v.status] || STATUS_BADGE_CLASSES.draft
                            }`}
                          >
                            {isEn ? st.en : st.ar}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openExistingVoucher(v)}
                              className="inline-flex items-center gap-1 rounded border border-[#B89A62]/40 px-2 py-1 text-[10.5px] font-semibold text-[#B89A62] hover:bg-[#B89A62]/15 cursor-pointer"
                            >
                              <Printer className="h-3 w-3" />
                              <span>{isEn ? 'View / Print' : 'عرض / طباعة'}</span>
                            </button>
                            {v.pdfUrl && (
                              <a
                                href={v.pdfUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded border border-emerald-400/40 px-2 py-1 text-[10.5px] font-semibold text-emerald-300 hover:bg-emerald-950/60"
                              >
                                <FileDown className="h-3 w-3" />
                                <span>PDF</span>
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => void openAuditHistory(v)}
                              title={isEn ? 'Audit & Approvals Log' : 'سجل التدقيق والاعتمادات'}
                              className="rounded border border-white/15 p-1 text-[#E8E6E1] hover:border-[#B89A62] cursor-pointer"
                            >
                              <History className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* VIEW 2 & 3: RECEIPT OR PAYMENT VOUCHER COMPOSER + LIVE A4 PREVIEW */}
      {/* ================================================================= */}
      {(viewMode === 'receipt' || viewMode === 'payment') && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Interactive Form Column */}
          <div className="lh-no-print xl:col-span-6 rounded-2xl border border-white/10 bg-[#161920] p-5 space-y-4 text-xs">
            {/* Composer Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
              <div>
                <h4 className="text-sm font-bold text-[#B89A62] flex items-center gap-2">
                  {viewMode === 'receipt' ? (
                    <>
                      <Receipt className="h-4 w-4 text-emerald-400" />
                      <span>
                        {activeVoucher
                          ? isEn ? `Receipt Voucher ${activeVoucher.number}` : `سند قبض رسمي — ${activeVoucher.number}`
                          : isEn ? 'Create Official Receipt Voucher' : 'إنشاء سند قبض رسمي (LH-REC)'}
                      </span>
                    </>
                  ) : (
                    <>
                      <Wallet className="h-4 w-4 text-amber-400" />
                      <span>
                        {activeVoucher
                          ? isEn ? `Payment Voucher ${activeVoucher.number}` : `سند صرف رسمي — ${activeVoucher.number}`
                          : isEn ? 'Create Official Payment Voucher' : 'إنشاء سند صرف رسمي (LH-DIS)'}
                      </span>
                    </>
                  )}
                </h4>
                {isLocked && (
                  <p className="mt-1 inline-flex items-center gap-1 text-[10.5px] font-semibold text-amber-200">
                    <Lock className="h-3 w-3" />
                    {isEn
                      ? 'Locked: Approved/issued/paid vouchers cannot be silently edited. Use cancel or reversal with a reason.'
                      : 'هذا السند مقفل بعد الاعتماد أو الإصدار — لا يمكن تعديله بصمت؛ استخدم الإلغاء أو العكس المحاسبي الموثّق.'}
                  </p>
                )}
              </div>

              <select
                value={viewMode === 'receipt' ? receiptForm.language : paymentForm.language}
                onChange={(e) => {
                  const lang = e.target.value === 'en' ? 'en' : 'ar';
                  if (viewMode === 'receipt') setReceiptForm({ ...receiptForm, language: lang });
                  else setPaymentForm({ ...paymentForm, language: lang });
                }}
                className="rounded-lg border border-white/15 bg-[#111318] px-2.5 py-1.5 text-[11px] text-white"
              >
                <option value="ar">العربية (RTL)</option>
                <option value="en">English (LTR)</option>
              </select>
            </div>

            {/* RECEIPT FORM FIELDS */}
            {viewMode === 'receipt' && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[#E8E6E1]/75 mb-1">{isEn ? 'Date *' : 'تاريخ السند *'}</label>
                    <input
                      type="date"
                      disabled={isLocked}
                      value={receiptForm.issue_date}
                      onChange={(e) => setReceiptForm({ ...receiptForm, issue_date: e.target.value })}
                      className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white disabled:opacity-50"
                    />
                  </div>
                  <div>
                    <label className="block text-[#E8E6E1]/75 mb-1">
                      {isEn ? 'Link Existing Client (Optional)' : 'ربط بملف عميل مسجل (اختياري)'}
                    </label>
                    <select
                      disabled={isLocked}
                      value={receiptForm.client_id}
                      onChange={(e) => {
                        const cid = e.target.value;
                        const cli = lookups.clients.find((c) => c.id === cid);
                        setReceiptForm((prev) => ({
                          ...prev,
                          client_id: cid,
                          payer_name: cli ? cli.company_name || cli.full_name : prev.payer_name,
                          payer_type: cli ? (cli.client_type as PartyType) : prev.payer_type,
                          payer_phone: cli?.phone || prev.payer_phone,
                        }));
                      }}
                      className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white disabled:opacity-50"
                    >
                      <option value="">{isEn ? '— Ad-hoc / No Linked Client —' : '— بدون ربط (إدخال الاسم مباشرةً) —'}</option>
                      {lookups.clients.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.full_name} {c.company_name ? `(${c.company_name})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-[#E8E6E1]/75 mb-1">
                      {isEn ? 'Received From (Name / Entity) *' : 'استلمنا من (اسم الشخص أو الشركة) *'}
                    </label>
                    <input
                      type="text"
                      disabled={isLocked}
                      data-testid="receipt-payer-name"
                      placeholder={isEn ? 'Full name or company name...' : 'الاسم الكامل أو اسم الشركة أو الجهة...'}
                      value={receiptForm.payer_name}
                      onChange={(e) => setReceiptForm({ ...receiptForm, payer_name: e.target.value })}
                      className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white disabled:opacity-50"
                    />
                  </div>
                  <div>
                    <label className="block text-[#E8E6E1]/75 mb-1">{isEn ? 'Party Type' : 'صفة الدافع'}</label>
                    <select
                      disabled={isLocked}
                      value={receiptForm.payer_type}
                      onChange={(e) => setReceiptForm({ ...receiptForm, payer_type: e.target.value as PartyType })}
                      className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white disabled:opacity-50"
                    >
                      {(Object.keys(PARTY_TYPE_LABELS) as PartyType[]).map((pt) => (
                        <option key={pt} value={pt}>
                          {isEn ? PARTY_TYPE_LABELS[pt].en : PARTY_TYPE_LABELS[pt].ar}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[#E8E6E1]/75 mb-1">{isEn ? 'Phone (Optional)' : 'رقم الهاتف (اختياري)'}</label>
                    <input
                      type="text"
                      dir="ltr"
                      disabled={isLocked}
                      value={receiptForm.payer_phone}
                      onChange={(e) => setReceiptForm({ ...receiptForm, payer_phone: e.target.value })}
                      className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white disabled:opacity-50"
                    />
                  </div>
                  <div>
                    <label className="block text-[#E8E6E1]/75 mb-1">{isEn ? 'Receipt Reason *' : 'سبب القبض (وذلك عن) *'}</label>
                    <select
                      disabled={isLocked}
                      value={receiptForm.receipt_reason}
                      onChange={(e) => {
                        const val = e.target.value;
                        const found = lookups.receiptReasons.find((r) => r.label_ar === val);
                        setReceiptForm((prev) => ({
                          ...prev,
                          receipt_reason: val,
                          fund_bucket:
                            found?.fund_bucket === 'client_trust_fund' ? 'client_trust_fund' : 'firm_fee',
                        }));
                      }}
                      className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white disabled:opacity-50"
                    >
                      {lookups.receiptReasons.map((r) => (
                        <option key={r.id} value={r.label_ar}>
                          {isEn && r.label_en ? r.label_en : r.label_ar}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[#E8E6E1]/75 mb-1">{isEn ? 'Fund Classification' : 'التصنيف المحاسبي للمبلغ'}</label>
                    <select
                      disabled={isLocked}
                      value={receiptForm.fund_bucket}
                      onChange={(e) =>
                        setReceiptForm({
                          ...receiptForm,
                          fund_bucket: e.target.value === 'client_trust_fund' ? 'client_trust_fund' : 'firm_fee',
                        })
                      }
                      className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white disabled:opacity-50"
                    >
                      <option value="firm_fee">{isEn ? 'Firm Fee Revenue' : 'أتعاب وإيرادات الشركة'}</option>
                      <option value="client_trust_fund">
                        {isEn ? 'Client Trust / Gov Fees (Segregated)' : 'أمانات / رسوم حكومية للعميل (منفصلة)'}
                      </option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[#E8E6E1]/75 mb-1">{isEn ? 'Payment Method' : 'طريقة الدفع'}</label>
                    <select
                      disabled={isLocked}
                      value={receiptForm.payment_method}
                      onChange={(e) =>
                        setReceiptForm({ ...receiptForm, payment_method: e.target.value as ExtendedPaymentMethod })
                      }
                      className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white disabled:opacity-50"
                    >
                      {(Object.keys(VOUCHER_PAYMENT_METHOD_LABELS) as ExtendedPaymentMethod[]).map((m) => (
                        <option key={m} value={m}>
                          {isEn ? VOUCHER_PAYMENT_METHOD_LABELS[m].en : VOUCHER_PAYMENT_METHOD_LABELS[m].ar}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[#E8E6E1]/75 mb-1">
                      {isEn ? 'Payment Account / Ref (Optional)' : 'الحساب / القناة المالية (اختياري)'}
                    </label>
                    <input
                      type="text"
                      disabled={isLocked}
                      placeholder={isEn ? 'Cash box, bank IBAN, cheque no...' : 'صندوق الشركة، رقم الحساب، رقم الصك...'}
                      value={receiptForm.payment_account}
                      onChange={(e) => setReceiptForm({ ...receiptForm, payment_account: e.target.value })}
                      className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white disabled:opacity-50"
                    />
                  </div>
                  <div>
                    <label className="block text-[#E8E6E1]/75 mb-1">
                      {isEn ? 'Previous Balance (Optional)' : 'الرصيد السابق (اختياري)'}
                    </label>
                    <input
                      type="number"
                      min="0"
                      dir="ltr"
                      disabled={isLocked}
                      value={receiptForm.previous_balance}
                      onChange={(e) => setReceiptForm({ ...receiptForm, previous_balance: e.target.value })}
                      className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 font-mono text-white disabled:opacity-50"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[#E8E6E1]/75 mb-1">{isEn ? 'Contract (Optional)' : 'العقد (اختياري)'}</label>
                    <select
                      disabled={isLocked}
                      value={receiptForm.contract_id}
                      onChange={(e) => setReceiptForm({ ...receiptForm, contract_id: e.target.value })}
                      className="w-full rounded-lg border border-white/15 bg-[#111318] px-2.5 py-2 text-white disabled:opacity-50"
                    >
                      <option value="">{isEn ? 'None' : '— بدون —'}</option>
                      {lookups.contracts.map((ct) => (
                        <option key={ct.id} value={ct.id}>
                          {ct.contract_number || ct.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[#E8E6E1]/75 mb-1">{isEn ? 'Case (Optional)' : 'القضية (اختياري)'}</label>
                    <select
                      disabled={isLocked}
                      value={receiptForm.case_id}
                      onChange={(e) => setReceiptForm({ ...receiptForm, case_id: e.target.value })}
                      className="w-full rounded-lg border border-white/15 bg-[#111318] px-2.5 py-2 text-white disabled:opacity-50"
                    >
                      <option value="">{isEn ? 'None' : '— بدون —'}</option>
                      {lookups.cases.map((cs) => (
                        <option key={cs.id} value={cs.id}>
                          {cs.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[#E8E6E1]/75 mb-1">{isEn ? 'Request Ref.' : 'مرجع الطلب'}</label>
                    <input
                      type="text"
                      dir="ltr"
                      disabled={isLocked}
                      value={receiptForm.request_reference}
                      onChange={(e) => setReceiptForm({ ...receiptForm, request_reference: e.target.value })}
                      className="w-full rounded-lg border border-white/15 bg-[#111318] px-2.5 py-2 text-white disabled:opacity-50"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[#E8E6E1]/75 mb-1">{isEn ? 'Received By Name' : 'اسم المستلم'}</label>
                    <input
                      type="text"
                      disabled={isLocked}
                      value={receiptForm.received_by_name}
                      onChange={(e) => setReceiptForm({ ...receiptForm, received_by_name: e.target.value })}
                      className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white disabled:opacity-50"
                    />
                  </div>
                  <div>
                    <label className="block text-[#E8E6E1]/75 mb-1">{isEn ? 'Accountant Name' : 'اسم المحاسب'}</label>
                    <input
                      type="text"
                      disabled={isLocked}
                      value={receiptForm.accountant_name}
                      onChange={(e) => setReceiptForm({ ...receiptForm, accountant_name: e.target.value })}
                      className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white disabled:opacity-50"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* PAYMENT FORM FIELDS (Client & Case are STRICTLY OPTIONAL!) */}
            {viewMode === 'payment' && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[#E8E6E1]/75 mb-1">{isEn ? 'Date *' : 'تاريخ الصرف *'}</label>
                    <input
                      type="date"
                      disabled={isLocked}
                      value={paymentForm.disbursement_date}
                      onChange={(e) => setPaymentForm({ ...paymentForm, disbursement_date: e.target.value })}
                      className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white disabled:opacity-50"
                    />
                  </div>
                  <div>
                    <label className="block text-[#E8E6E1]/75 mb-1">{isEn ? 'Expense Category *' : 'تصنيف المصروف *'}</label>
                    <select
                      disabled={isLocked}
                      data-testid="payment-category-select"
                      value={paymentForm.expense_category_code}
                      onChange={(e) =>
                        setPaymentForm({
                          ...paymentForm,
                          expense_category_code: e.target.value,
                          expense_type_id: '',
                        })
                      }
                      className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white disabled:opacity-50"
                    >
                      {lookups.expenseCategories.map((c) => (
                        <option key={c.code} value={c.code}>
                          {isEn ? c.name_en || c.name_ar : c.name_ar}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[#E8E6E1]/75 mb-1">{isEn ? 'Expense Nature' : 'طبيعة المصروف'}</label>
                    <select
                      disabled={isLocked}
                      value={paymentForm.expense_nature}
                      onChange={(e) =>
                        setPaymentForm({
                          ...paymentForm,
                          expense_nature: e.target.value === 'fixed' ? 'fixed' : 'variable',
                        })
                      }
                      className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white disabled:opacity-50"
                    >
                      <option value="variable">{isEn ? 'Variable' : 'متغير'}</option>
                      <option value="fixed">{isEn ? 'Fixed' : 'ثابت'}</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-[#E8E6E1]/75 mb-1">
                      {isEn ? 'Paid To (Beneficiary) *' : 'صُرف إلى (اسم المستفيد) *'}
                    </label>
                    <input
                      type="text"
                      disabled={isLocked}
                      data-testid="payment-beneficiary-name"
                      placeholder={isEn ? 'Vendor, landlord, entity, or staff...' : 'اسم المجهز، المؤجر، الدائرة، أو الموظف...'}
                      value={paymentForm.beneficiary_name}
                      onChange={(e) => setPaymentForm({ ...paymentForm, beneficiary_name: e.target.value })}
                      className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white disabled:opacity-50"
                    />
                  </div>
                  <div>
                    <label className="block text-[#E8E6E1]/75 mb-1">{isEn ? 'Beneficiary Type' : 'صفة المستفيد'}</label>
                    <select
                      disabled={isLocked}
                      value={paymentForm.beneficiary_type}
                      onChange={(e) =>
                        setPaymentForm({ ...paymentForm, beneficiary_type: e.target.value as PartyType })
                      }
                      className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white disabled:opacity-50"
                    >
                      {(Object.keys(PARTY_TYPE_LABELS) as PartyType[]).map((pt) => (
                        <option key={pt} value={pt}>
                          {isEn ? PARTY_TYPE_LABELS[pt].en : PARTY_TYPE_LABELS[pt].ar}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[#E8E6E1]/75 mb-1">{isEn ? 'Expense Type' : 'نوع المصروف'}</label>
                    <select
                      disabled={isLocked}
                      value={paymentForm.expense_type_id}
                      onChange={(e) => {
                        const tid = e.target.value;
                        const found = lookups.expenseTypes.find((t) => t.id === tid);
                        setPaymentForm((prev) => ({
                          ...prev,
                          expense_type_id: tid,
                          expense_type: found?.name_ar || prev.expense_type,
                        }));
                      }}
                      className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white disabled:opacity-50"
                    >
                      <option value="">{isEn ? '— Select or type below —' : '— اختر أو اكتب يدوياً —'}</option>
                      {filteredExpenseTypes.map((t) => (
                        <option key={t.id} value={t.id}>
                          {isEn && t.name_en ? t.name_en : t.name_ar}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[#E8E6E1]/75 mb-1">{isEn ? 'Cost Center (Optional)' : 'مركز التكلفة (اختياري)'}</label>
                    <select
                      disabled={isLocked}
                      value={paymentForm.cost_center_id}
                      onChange={(e) => setPaymentForm({ ...paymentForm, cost_center_id: e.target.value })}
                      className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white disabled:opacity-50"
                    >
                      <option value="">{isEn ? '— None —' : '— بدون —'}</option>
                      {lookups.costCenters.map((cc) => (
                        <option key={cc.id} value={cc.id}>
                          {isEn && cc.name_en ? cc.name_en : cc.name_ar}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[#E8E6E1]/75 mb-1">{isEn ? 'Payment Method' : 'طريقة الدفع'}</label>
                    <select
                      disabled={isLocked}
                      value={paymentForm.payment_method}
                      onChange={(e) =>
                        setPaymentForm({ ...paymentForm, payment_method: e.target.value as ExtendedPaymentMethod })
                      }
                      className="w-full rounded-lg border border-white/15 bg-[#111318] px-2.5 py-2 text-white disabled:opacity-50"
                    >
                      {(Object.keys(VOUCHER_PAYMENT_METHOD_LABELS) as ExtendedPaymentMethod[]).map((m) => (
                        <option key={m} value={m}>
                          {isEn ? VOUCHER_PAYMENT_METHOD_LABELS[m].en : VOUCHER_PAYMENT_METHOD_LABELS[m].ar}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[#E8E6E1]/75 mb-1">{isEn ? 'Account / Channel' : 'الحساب / القناة'}</label>
                    <input
                      type="text"
                      disabled={isLocked}
                      value={paymentForm.payment_account}
                      onChange={(e) => setPaymentForm({ ...paymentForm, payment_account: e.target.value })}
                      className="w-full rounded-lg border border-white/15 bg-[#111318] px-2.5 py-2 text-white disabled:opacity-50"
                    />
                  </div>
                  <div>
                    <label className="block text-[#E8E6E1]/75 mb-1">{isEn ? 'Invoice / Doc No.' : 'رقم الفاتورة / الوصل'}</label>
                    <input
                      type="text"
                      dir="ltr"
                      disabled={isLocked}
                      value={paymentForm.invoice_number}
                      onChange={(e) => setPaymentForm({ ...paymentForm, invoice_number: e.target.value })}
                      className="w-full rounded-lg border border-white/15 bg-[#111318] px-2.5 py-2 text-white font-mono disabled:opacity-50"
                    />
                  </div>
                </div>

                {/* Optional Client/Case/Contract — NEVER mandatory for Office/Company expenses */}
                <div className="rounded-lg border border-white/10 bg-[#111318]/70 p-3 space-y-2">
                  <p className="text-[10.5px] font-semibold text-[#B89A62]">
                    {isEn
                      ? 'Optional Linkages (Leave blank for internal Office / Company expenses)'
                      : 'الربط الاختياري بالعميل أو القضية (يُترك فارغاً لمصروفات المكتب والشركة)'}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <select
                      disabled={isLocked}
                      value={paymentForm.client_id}
                      onChange={(e) => setPaymentForm({ ...paymentForm, client_id: e.target.value })}
                      className="rounded-lg border border-white/15 bg-[#161920] px-2.5 py-1.5 text-white disabled:opacity-50"
                    >
                      <option value="">{isEn ? 'No Client' : '— بدون عميل —'}</option>
                      {lookups.clients.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.full_name}
                        </option>
                      ))}
                    </select>
                    <select
                      disabled={isLocked}
                      value={paymentForm.case_id}
                      onChange={(e) => setPaymentForm({ ...paymentForm, case_id: e.target.value })}
                      className="rounded-lg border border-white/15 bg-[#161920] px-2.5 py-1.5 text-white disabled:opacity-50"
                    >
                      <option value="">{isEn ? 'No Case' : '— بدون قضية —'}</option>
                      {lookups.cases.map((cs) => (
                        <option key={cs.id} value={cs.id}>
                          {cs.title}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      dir="ltr"
                      disabled={isLocked}
                      placeholder={isEn ? 'Request Ref.' : 'مرجع الطلب'}
                      value={paymentForm.request_reference}
                      onChange={(e) => setPaymentForm({ ...paymentForm, request_reference: e.target.value })}
                      className="rounded-lg border border-white/15 bg-[#161920] px-2.5 py-1.5 text-white disabled:opacity-50"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[#E8E6E1]/75 mb-1">{isEn ? 'Executed By Name' : 'اسم منفّذ الصرف'}</label>
                  <input
                    type="text"
                    disabled={isLocked}
                    value={paymentForm.executed_by_name}
                    onChange={(e) => setPaymentForm({ ...paymentForm, executed_by_name: e.target.value })}
                    className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white disabled:opacity-50"
                  />
                </div>
              </div>
            )}

            {/* SHARED AMOUNT / MULTI-ROW ITEMS TOGGLE */}
            <div className="border-t border-white/10 pt-3 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex rounded-lg border border-white/15 bg-[#111318] p-0.5 text-[11px]">
                  <button
                    type="button"
                    disabled={isLocked}
                    data-testid="toggle-direct-amount"
                    onClick={() => {
                      if (viewMode === 'receipt') setReceiptForm({ ...receiptForm, use_line_items: false });
                      else setPaymentForm({ ...paymentForm, use_line_items: false });
                    }}
                    className={`rounded-md px-3 py-1.5 font-semibold cursor-pointer ${
                      !activeUseLineItems ? 'bg-[#B89A62] text-[#111318] font-bold' : 'text-[#E8E6E1]'
                    }`}
                  >
                    {isEn ? 'Single Direct Amount' : 'مبلغ واحد مباشر'}
                  </button>
                  <button
                    type="button"
                    disabled={isLocked}
                    data-testid="toggle-line-items"
                    onClick={() => {
                      if (viewMode === 'receipt') setReceiptForm({ ...receiptForm, use_line_items: true });
                      else setPaymentForm({ ...paymentForm, use_line_items: true });
                    }}
                    className={`inline-flex items-center gap-1 rounded-md px-3 py-1.5 font-semibold cursor-pointer ${
                      activeUseLineItems ? 'bg-[#B89A62] text-[#111318] font-bold' : 'text-[#E8E6E1]'
                    }`}
                  >
                    <Table2 className="h-3 w-3" />
                    <span>{isEn ? 'Multi-Row Items Table' : 'جدول بنود متعددة'}</span>
                  </button>
                </div>

                <select
                  aria-label={isEn ? 'Currency' : 'العملة'}
                  disabled={isLocked}
                  value={activeCurrency}
                  onChange={(e) => syncCurrency(e.target.value === 'USD' ? 'USD' : 'IQD')}
                  className="rounded-lg border border-[#B89A62]/40 bg-[#111318] px-2.5 py-1.5 text-[11px] font-bold text-[#B89A62] disabled:opacity-50"
                >
                  <option value="IQD">{isEn ? 'IQD — Iraqi Dinar' : 'د.ع — دينار عراقي (IQD)'}</option>
                  <option value="USD">{isEn ? 'USD — US Dollar' : 'دولار أمريكي (USD)'}</option>
                </select>
              </div>

              {!activeUseLineItems ? (
                <div className="space-y-2">
                  <div>
                    <label className="block text-[#E8E6E1]/75 mb-1">
                      {isEn ? 'Amount (Numeric) *' : 'المبلغ رقماً *'}
                    </label>
                    <input
                      type="number"
                      step={activeCurrency === 'USD' ? '0.01' : '1'}
                      min="0"
                      dir="ltr"
                      disabled={isLocked}
                      data-testid="voucher-direct-amount"
                      placeholder="0"
                      value={viewMode === 'receipt' ? receiptForm.amount : paymentForm.amount}
                      onChange={(e) => {
                        if (viewMode === 'receipt') setReceiptForm({ ...receiptForm, amount: e.target.value });
                        else setPaymentForm({ ...paymentForm, amount: e.target.value });
                      }}
                      className="w-full rounded-lg border border-[#B89A62]/45 bg-[#111318] px-3 py-2.5 font-mono text-base font-bold text-[#F5E7C6] tabular-nums disabled:opacity-50"
                    />
                  </div>
                  <div className="rounded-lg border border-[#B89A62]/25 bg-[#0F223D]/40 px-3 py-2 text-[11px] text-[#E8E6E1]/90">
                    <strong className="text-[#B89A62]">{isEn ? 'In words: ' : 'كتابةً (تفقيط تلقائي): '}</strong>
                    {liveWords}
                  </div>
                </div>
              ) : (
                <DisbursementItemsTableBuilder
                  rows={lineItems}
                  settings={{ ...tableSettings, currency: activeCurrency }}
                  computed={computedTable}
                  issues={tableIssues}
                  onChangeRows={setLineItems}
                  onChangeSettings={(next) => {
                    setTableSettings(next);
                    if (next.currency !== activeCurrency) syncCurrency(next.currency);
                  }}
                  language={viewMode === 'receipt' ? receiptForm.language : paymentForm.language}
                  disabled={isLocked}
                />
              )}

              {/* Shared Description & Additional Notes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#E8E6E1]/75 mb-1">
                    {isEn ? 'Details / Statement' : 'التفاصيل والبيان'}
                  </label>
                  <textarea
                    rows={2}
                    disabled={isLocked}
                    value={viewMode === 'receipt' ? receiptForm.description : paymentForm.description}
                    onChange={(e) => {
                      if (viewMode === 'receipt') setReceiptForm({ ...receiptForm, description: e.target.value });
                      else setPaymentForm({ ...paymentForm, description: e.target.value });
                    }}
                    className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white disabled:opacity-50"
                  />
                </div>
                <div>
                  <label className="block text-[#E8E6E1]/75 mb-1">
                    {isEn ? 'Additional Notes' : 'ملاحظات إضافية'}
                  </label>
                  <textarea
                    rows={2}
                    disabled={isLocked}
                    value={viewMode === 'receipt' ? receiptForm.notes : paymentForm.notes}
                    onChange={(e) => {
                      if (viewMode === 'receipt') setReceiptForm({ ...receiptForm, notes: e.target.value });
                      else setPaymentForm({ ...paymentForm, notes: e.target.value });
                    }}
                    className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white disabled:opacity-50"
                  />
                </div>
              </div>
            </div>

            {/* WORKFLOW, ARCHIVE & ACTION BUTTONS */}
            <div className="border-t border-white/10 pt-4 space-y-3">
              {!isLocked && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    data-testid="btn-save-voucher-draft"
                    onClick={() => void handleSaveVoucher(false)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#B89A62] px-4 py-2 text-xs font-bold text-[#111318] hover:bg-[#cbb07d] disabled:opacity-50 cursor-pointer"
                  >
                    <FileCheck2 className="h-3.5 w-3.5" />
                    <span>
                      {activeVoucher
                        ? isEn ? 'Update Draft' : 'حفظ تعديلات المسودة'
                        : isEn ? 'Save as Draft' : 'حفظ كمسودة'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={saving}
                    data-testid="btn-submit-voucher-approval"
                    onClick={() =>
                      activeVoucher
                        ? void handleWorkflow('pending_approval')
                        : void handleSaveVoucher(true)
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/50 bg-amber-950/60 px-3.5 py-2 text-xs font-bold text-amber-200 hover:bg-amber-900/70 cursor-pointer"
                  >
                    <Clock className="h-3.5 w-3.5" />
                    <span>{isEn ? 'Submit for Approval' : 'إرسال للاعتماد'}</span>
                  </button>
                </div>
              )}

              {/* Saved Voucher Approval, Issue, Paid & Reversal Controls */}
              {activeVoucher && (
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-2">
                    {canApproveVoucher(userRole) &&
                      ['draft', 'pending_approval', 'reviewed'].includes(activeVoucher.status) && (
                        <button
                          type="button"
                          disabled={saving}
                          data-testid="btn-approve-voucher"
                          onClick={() => void handleWorkflow('approved')}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-500 cursor-pointer"
                        >
                          <ShieldCheck className="h-3.5 w-3.5" />
                          <span>{isEn ? 'Approve Voucher' : 'اعتماد السند'}</span>
                        </button>
                      )}

                    {canIssueVoucher(userRole) &&
                      ['draft', 'pending_approval', 'reviewed', 'approved'].includes(activeVoucher.status) && (
                        <button
                          type="button"
                          disabled={saving}
                          data-testid="btn-issue-voucher"
                          onClick={() => void handleWorkflow('issued')}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#B89A62] bg-[#0F223D] px-3.5 py-2 text-xs font-bold text-[#F5E7C6] hover:bg-[#173055] cursor-pointer"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 text-[#B89A62]" />
                          <span>{isEn ? 'Issue Official Voucher' : 'إصدار السند الرسمي'}</span>
                        </button>
                      )}

                    {activeVoucher.voucherType === 'payment' &&
                      canMarkPaymentVoucherPaid(userRole) &&
                      ['approved', 'issued'].includes(activeVoucher.status) && (
                        <button
                          type="button"
                          disabled={saving}
                          data-testid="btn-mark-voucher-paid"
                          onClick={() => void handleWorkflow('paid')}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-bold text-[#0B1215] hover:bg-emerald-400 cursor-pointer"
                        >
                          <Banknote className="h-3.5 w-3.5" />
                          <span>{isEn ? 'Confirm Actual Payment (Post Expense)' : 'تسجيل الدفع الفعلي (ترحيل المصروف)'}</span>
                        </button>
                      )}

                    <button
                      type="button"
                      onClick={() => void openAuditHistory(activeVoucher)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs font-semibold text-[#E8E6E1] hover:border-[#B89A62] cursor-pointer"
                    >
                      <History className="h-3.5 w-3.5" />
                      <span>{isEn ? 'Audit Log' : 'سجل التدقيق'}</span>
                    </button>
                  </div>

                  {/* Documented Cancel / Reversal Box */}
                  {canCancelOrReverseVoucher(userRole) &&
                    !['cancelled', 'reversed'].includes(activeVoucher.status) && (
                      <div className="rounded-lg border border-red-400/30 bg-red-950/30 p-3 flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          placeholder={
                            isEn
                              ? 'Required reason to cancel / reverse...'
                              : 'سبب موثّق لإلغاء أو عكس السند (إلزامي)...'
                          }
                          value={actionReason}
                          onChange={(e) => setActionReason(e.target.value)}
                          className="flex-1 min-w-[180px] rounded border border-red-400/30 bg-[#111318] px-2.5 py-1.5 text-white"
                        />
                        {activeVoucher.status !== 'paid' && (
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => void handleWorkflow('cancelled')}
                            className="rounded border border-red-400/60 bg-red-900/60 px-3 py-1.5 text-[11px] font-bold text-red-100 cursor-pointer"
                          >
                            {isEn ? 'Cancel' : 'إلغاء السند'}
                          </button>
                        )}
                        {['approved', 'issued', 'paid'].includes(activeVoucher.status) && (
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => void handleWorkflow('reversed')}
                            className="rounded border border-orange-400/60 bg-orange-900/60 px-3 py-1.5 text-[11px] font-bold text-orange-100 cursor-pointer"
                          >
                            {isEn ? 'Reverse Entry' : 'عكس محاسبي'}
                          </button>
                        )}
                      </div>
                    )}

                  {/* Private Attachments & Final PDF Copy Archive */}
                  <div className="rounded-lg border border-white/10 bg-[#111318] p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-[#B89A62]">
                        {isEn ? 'Private Attachments & Archived PDF' : 'المرفقات المؤيدة ونسخة PDF المؤرشفة'}
                      </span>
                      <div className="flex flex-wrap gap-2">
                        <label className="inline-flex items-center gap-1 rounded border border-white/15 bg-[#161920] px-2.5 py-1 text-[10.5px] font-semibold text-[#E8E6E1] hover:border-[#B89A62] cursor-pointer">
                          <FileUp className="h-3 w-3 text-[#B89A62]" />
                          <span>{uploadingFile ? '...' : isEn ? 'Attach File' : 'إرفاق مستند'}</span>
                          <input
                            type="file"
                            className="hidden"
                            accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx"
                            disabled={uploadingFile}
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) void handleUploadAttachment(f, 'supporting');
                              e.target.value = '';
                            }}
                          />
                        </label>
                        <label className="inline-flex items-center gap-1 rounded border border-emerald-400/40 bg-emerald-950/60 px-2.5 py-1 text-[10.5px] font-semibold text-emerald-200 hover:bg-emerald-900/70 cursor-pointer">
                          <FileDown className="h-3 w-3" />
                          <span>{isEn ? 'Archive Final PDF' : 'أرشفة نسخة PDF'}</span>
                          <input
                            type="file"
                            className="hidden"
                            accept=".pdf,application/pdf"
                            disabled={uploadingFile}
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) void handleUploadAttachment(f, 'export_pdf');
                              e.target.value = '';
                            }}
                          />
                        </label>
                      </div>
                    </div>

                    {Array.isArray(activeVoucher.attachments) && activeVoucher.attachments.length > 0 ? (
                      <div className="space-y-1">
                        {activeVoucher.attachments.map((att: any) => (
                          <a
                            key={att.id}
                            href={att.signedUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center justify-between gap-2 rounded border border-white/10 bg-[#161920] px-2.5 py-1.5 text-[10.5px] text-[#E8E6E1] hover:border-[#B89A62]"
                          >
                            <span className="truncate">
                              {att.attachment_kind === 'export_pdf' ? 'PDF: ' : ''}
                              {att.original_name}
                            </span>
                            <ExternalLink className="h-3 w-3 shrink-0 text-[#B89A62]" />
                          </a>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[10.5px] text-[#E8E6E1]/50">
                        {isEn
                          ? 'No files attached yet. Use "Print / Save PDF" to generate a crisp vector PDF, then archive it here if needed.'
                          : 'لا توجد مرفقات بعد. اضغط «طباعة / حفظ PDF» لاستخراج نسخة متجهة عالية الدقة، ويمكن أرشفتها هنا بحماية كاملة.'}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Live Official A4 Letterhead Preview Column */}
          <div className="xl:col-span-6">
            <OfficialVoucherA4Preview
              data={previewData}
              onToggleLetterhead={(next) => {
                if (viewMode === 'receipt') setReceiptForm({ ...receiptForm, use_letterhead: next });
                else setPaymentForm({ ...paymentForm, use_letterhead: next });
              }}
            />
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* AUDIT & APPROVAL HISTORY MODAL                                    */}
      {/* ================================================================= */}
      {auditModal && (
        <div
          className="lh-no-print fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          onClick={() => setAuditModal(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-2xl border border-[#B89A62]/45 bg-[#161920] p-5 space-y-4 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <h4 className="text-sm font-bold text-[#B89A62]">
                  {isEn ? 'Voucher Audit & Approval Log' : 'سجل التدقيق والاعتمادات للسند المالي'}
                </h4>
                <p className="font-mono text-[11px] text-white mt-0.5" dir="ltr">
                  {auditModal.voucher.number}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAuditModal(null)}
                className="rounded-lg p-1.5 text-[#E8E6E1] hover:bg-white/10 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 rounded-xl border border-white/10 bg-[#111318] p-3">
              <p>
                <strong className="text-[#B89A62]">{isEn ? 'Created By: ' : 'أنشأه: '}</strong>
                {auditModal.voucher.createdByName || '—'}
              </p>
              <p>
                <strong className="text-[#B89A62]">{isEn ? 'Approved By: ' : 'اعتمده: '}</strong>
                {auditModal.voucher.approvedByNameResolved || '—'}
              </p>
            </div>

            <div className="space-y-2">
              <h5 className="font-bold text-white">{isEn ? 'Approvals Timeline' : 'مسار الاعتمادات والحالات'}</h5>
              {auditModal.approvals.length === 0 ? (
                <p className="text-[#E8E6E1]/60">{isEn ? 'No approval records.' : 'لا توجد سجلات اعتماد بعد.'}</p>
              ) : (
                auditModal.approvals.map((ap: any) => (
                  <div key={ap.id} className="rounded-lg border border-white/10 bg-[#111318] p-2.5 flex flex-wrap justify-between gap-2">
                    <span>
                      <strong className="text-emerald-300">{ap.actor_username}</strong> ({ap.actor_role}) —{' '}
                      {ap.from_status || 'new'} → <strong className="text-[#F5E7C6]">{ap.to_status}</strong>
                      {ap.comment ? ` · ${ap.comment}` : ''}
                    </span>
                    <span className="font-mono text-[10px] text-[#E8E6E1]/60" dir="ltr">
                      {String(ap.created_at || '').slice(0, 19).replace('T', ' ')}
                    </span>
                  </div>
                ))
              )}
            </div>

            <div className="space-y-2">
              <h5 className="font-bold text-white">{isEn ? 'Audit Trail' : 'سجل التدقيق الكامل'}</h5>
              {auditModal.auditLogs.length === 0 ? (
                <p className="text-[#E8E6E1]/60">{isEn ? 'No audit entries.' : 'لا توجد حركات تدقيق.'}</p>
              ) : (
                auditModal.auditLogs.map((log: any) => (
                  <div key={log.id} className="rounded-lg border border-white/10 bg-[#111318] p-2.5 flex flex-wrap justify-between gap-2">
                    <span>
                      <strong className="text-[#B89A62]">{log.action}</strong> — {log.actor_username} ({log.actor_role})
                    </span>
                    <span className="font-mono text-[10px] text-[#E8E6E1]/60" dir="ltr">
                      {String(log.created_at || '').slice(0, 19).replace('T', ' ')}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

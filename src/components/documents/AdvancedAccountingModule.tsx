import React, { useCallback, useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  BarChart3,
  Building2,
  CalendarClock,
  CheckCircle2,
  Download,
  ExternalLink,
  FileUp,
  FolderCog,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  Settings2,
  Wallet,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  amountToArabicWords,
  amountToEnglishWords,
  formatMoney,
  type CurrencyCode,
} from '../../lib/documents';
import {
  DISBURSEMENT_STATUS_LABELS,
  EXPENSE_CATEGORY_META,
  EXPENSE_NATURE_LABELS,
  EXTENDED_PAYMENT_METHOD_LABELS,
  OFFICIAL_RECEIPT_VOUCHER_PATH,
  RECURRENCE_INTERVAL_LABELS,
  canApproveOrRejectDisbursement,
  canCreateNonClientDisbursement,
  canManageAccountingSettings,
  canMarkDisbursementPaid,
  canReviewDisbursement,
  canReverseOrCancelDisbursement,
  canViewFinancialReports,
  sanitizeSpreadsheetCell,
  type DisbursementStatus,
  type ExpenseCategoryCode,
  type ExpenseNature,
  type ExtendedPaymentMethod,
  type RecurrenceInterval,
} from '../../lib/accounting';
import type { UserRole } from '../../lib/domain';
import { DocumentA4Preview } from './DocumentA4Preview';

export type AccountingTab = 'disbursements' | 'recurring' | 'reports' | 'settings';

type ReportKey =
  | 'daily'
  | 'monthly'
  | 'yearly'
  | 'fixed_vs_variable'
  | 'office'
  | 'company'
  | 'client'
  | 'case'
  | 'by_beneficiary'
  | 'by_cost_center'
  | 'recurring_alerts'
  | 'period_comparison';

const REPORT_DEFS: Array<{ id: ReportKey; ar: string; en: string }> = [
  { id: 'daily', ar: '1. يومي', en: '1. Daily' },
  { id: 'monthly', ar: '2. شهري', en: '2. Monthly' },
  { id: 'yearly', ar: '3. سنوي', en: '3. Yearly' },
  { id: 'fixed_vs_variable', ar: '4. ثابت مقابل متغير', en: '4. Fixed vs Variable' },
  { id: 'office', ar: '5. مصروفات المكتب', en: '5. Office Expenses' },
  { id: 'company', ar: '6. مصروفات الشركة', en: '6. Company Expenses' },
  { id: 'client', ar: '7. مصروفات العملاء', en: '7. Client Expenses' },
  { id: 'case', ar: '8. مصروفات القضايا', en: '8. Case Expenses' },
  { id: 'by_beneficiary', ar: '9. حسب المستفيد', en: '9. By Beneficiary' },
  { id: 'by_cost_center', ar: '10. حسب مركز التكلفة', en: '10. By Cost Center' },
  { id: 'recurring_alerts', ar: '11. المصروفات الدورية والاستحقاق', en: '11. Recurring & Due Alerts' },
  { id: 'period_comparison', ar: '12. مقارنة الفترات', en: '12. Period Comparison' },
];

interface AdvancedAccountingModuleProps {
  initialTab?: AccountingTab;
  authToken: string;
  userRole: UserRole;
  isEn: boolean;
  clients: any[];
  contracts: any[];
  onRefreshParent: () => Promise<void>;
  onNotify: (msg: string) => void;
}

const genKey = () =>
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `dis-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

export const AdvancedAccountingModule: React.FC<AdvancedAccountingModuleProps> = ({
  initialTab = 'disbursements',
  authToken,
  userRole,
  isEn,
  clients,
  contracts,
  onRefreshParent,
  onNotify,
}) => {
  const canNonClient = canCreateNonClientDisbursement(userRole);
  const canReview = canReviewDisbursement(userRole);
  const canApprove = canApproveOrRejectDisbursement(userRole);
  const canPay = canMarkDisbursementPaid(userRole);
  const canReverse = canReverseOrCancelDisbursement(userRole);
  const canReports = canViewFinancialReports(userRole);
  const canSettings = canManageAccountingSettings(userRole);

  const [tab, setTab] = useState<AccountingTab>(
    initialTab === 'reports' && !canReports ? 'disbursements' : initialTab
  );
  useEffect(() => {
    if (initialTab === 'reports' && !canReports) setTab('disbursements');
    else setTab(initialTab);
  }, [initialTab, canReports]);

  const [categories, setCategories] = useState<any[]>([]);
  const [expenseTypes, setExpenseTypes] = useState<any[]>([]);
  const [costCenters, setCostCenters] = useState<any[]>([]);
  const [casesList, setCasesList] = useState<any[]>([]);
  const [disbursements, setDisbursements] = useState<any[]>([]);
  const [recurring, setRecurring] = useState<any[]>([]);
  const [reportData, setReportData] = useState<any | null>(null);
  const [voucherAsset, setVoucherAsset] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');

  // Disbursement Filters
  const [fCat, setFCat] = useState('all');
  const [fNature, setFNature] = useState('all');
  const [fStatus, setFStatus] = useState('all');
  const [fCur, setFCur] = useState('all');
  const [fSearch, setFSearch] = useState('');
  const [fFrom, setFFrom] = useState('');
  const [fTo, setFTo] = useState('');

  // Create Disbursement Form
  const defaultCategoryCode: ExpenseCategoryCode = canNonClient ? 'office' : 'client';
  const [form, setForm] = useState({
    expense_category_code: defaultCategoryCode as ExpenseCategoryCode,
    expense_type_id: '',
    expense_type: '',
    expense_nature: 'variable' as ExpenseNature,
    cost_center_id: '',
    beneficiary_entity: '',
    beneficiary_name: '',
    beneficiary_phone: '',
    description: '',
    amount: '',
    currency: 'IQD' as CurrencyCode,
    payment_method: 'cash' as ExtendedPaymentMethod,
    payment_account: '',
    invoice_number: '',
    disbursement_date: new Date().toISOString().slice(0, 10),
    client_id: '',
    case_id: '',
    contract_id: '',
    internal_notes: '',
    language: 'ar' as 'ar' | 'en',
    submit_for_approval: true,
    idempotency_key: genKey(),
  });
  const [submitting, setSubmitting] = useState(false);

  const [selectedDis, setSelectedDis] = useState<any | null>(null);
  const [useLetterhead, setUseLetterhead] = useState(true);
  const [actionReason, setActionReason] = useState('');
  const [uploadKind, setUploadKind] = useState<'gov_receipt' | 'invoice' | 'supporting' | 'signed_voucher'>('gov_receipt');
  const [uploadingId, setUploadingId] = useState<string | null>(null);

  // Recurring Expense Form
  const [recForm, setRecForm] = useState({
    expense_name: '',
    category_id: '',
    expense_type_id: '',
    cost_center_id: '',
    expense_nature: 'fixed' as ExpenseNature,
    expected_amount: '',
    currency: 'IQD' as CurrencyCode,
    beneficiary_name: '',
    financial_account: '',
    interval_type: 'monthly' as RecurrenceInterval,
    custom_interval_days: '30',
    next_due_date: new Date().toISOString().slice(0, 10),
    alert_days_before: '7',
    notes: '',
  });

  // Reports state
  const [repCurrency, setRepCurrency] = useState<CurrencyCode>('IQD');
  const [repFrom, setRepFrom] = useState('');
  const [repTo, setRepTo] = useState('');
  const [activeReport, setActiveReport] = useState<ReportKey>('monthly');

  // Settings CRUD state
  const [newCat, setNewCat] = useState({ name_ar: '', name_en: '', accounting_bucket: 'firm_operating' });
  const [newType, setNewType] = useState({ category_id: '', name_ar: '', name_en: '', default_nature: 'variable' });
  const [newCenter, setNewCenter] = useState({ code: '', name_ar: '', name_en: '', description: '' });

  const jsonHeaders = useMemo(
    () => ({ Authorization: `Bearer ${authToken}`, 'Content-Type': 'application/json' }),
    [authToken]
  );

  const loadMetadata = useCallback(async () => {
    const h = { Authorization: `Bearer ${authToken}` };
    const [catRes, typeRes, ccRes, caseRes, assetRes] = await Promise.all([
      fetch('/api/admin/accounting/categories', { headers: h }),
      fetch('/api/admin/accounting/expense-types', { headers: h }),
      fetch('/api/admin/accounting/cost-centers', { headers: h }),
      fetch('/api/admin/accounting/cases-list', { headers: h }),
      fetch('/api/admin/accounting/receipt-voucher-asset', { headers: h }),
    ]);
    if (catRes.ok) setCategories(await catRes.json());
    if (typeRes.ok) setExpenseTypes(await typeRes.json());
    if (ccRes.ok) setCostCenters(await ccRes.json());
    if (caseRes.ok) setCasesList(await caseRes.json());
    if (assetRes.ok) setVoucherAsset(await assetRes.json());
  }, [authToken]);

  const loadDisbursements = useCallback(async () => {
    const qs = new URLSearchParams();
    if (fCat !== 'all') qs.set('category', fCat);
    if (fNature !== 'all') qs.set('nature', fNature);
    if (fStatus !== 'all') qs.set('status', fStatus);
    if (fCur !== 'all') qs.set('currency', fCur);
    if (fFrom) qs.set('from', fFrom);
    if (fTo) qs.set('to', fTo);
    if (fSearch.trim()) qs.set('q', fSearch.trim());
    const res = await fetch(`/api/admin/accounting/disbursements?${qs.toString()}`, {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.ok) {
      const list = await res.json();
      setDisbursements(list);
      setSelectedDis((prev: any) => (prev ? list.find((x: any) => x.id === prev.id) || prev : null));
    }
  }, [authToken, fCat, fNature, fStatus, fCur, fFrom, fTo, fSearch]);

  const loadRecurringAndReports = useCallback(async () => {
    if (!canReports) return;
    const h = { Authorization: `Bearer ${authToken}` };
    const rQs = new URLSearchParams({ currency: repCurrency });
    if (repFrom) rQs.set('from', repFrom);
    if (repTo) rQs.set('to', repTo);
    const [recRes, repRes] = await Promise.all([
      fetch('/api/admin/accounting/recurring', { headers: h }),
      fetch(`/api/admin/accounting/reports/summary?${rQs.toString()}`, { headers: h }),
    ]);
    if (recRes.ok) setRecurring(await recRes.json());
    if (repRes.ok) setReportData(await repRes.json());
  }, [authToken, canReports, repCurrency, repFrom, repTo]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    Promise.all([loadMetadata(), loadDisbursements(), loadRecurringAndReports()]).finally(() => {
      if (alive) setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [loadMetadata, loadDisbursements, loadRecurringAndReports]);

  const activeCategoryObj = useMemo(
    () => categories.find((c) => c.code === form.expense_category_code),
    [categories, form.expense_category_code]
  );

  const filteredTypesForForm = useMemo(() => {
    if (!activeCategoryObj) return expenseTypes;
    return expenseTypes.filter((et) => et.category_id === activeCategoryObj.id && et.is_active === 1);
  }, [expenseTypes, activeCategoryObj]);

  const availableCategoryCodes: ExpenseCategoryCode[] = canNonClient
    ? ['office', 'company', 'client', 'case']
    : ['client', 'case'];

  const handleSelectCategory = (code: ExpenseCategoryCode) => {
    const cat = categories.find((c) => c.code === code);
    const firstType = cat ? expenseTypes.find((et) => et.category_id === cat.id && et.is_active === 1) : null;
    setForm((prev) => ({
      ...prev,
      expense_category_code: code,
      expense_type_id: firstType?.id || '',
      expense_type: firstType?.name_ar || '',
      expense_nature: (firstType?.default_nature === 'fixed' ? 'fixed' : 'variable') as ExpenseNature,
    }));
  };

  const handleCreateDisbursement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErr('');
    const amt = Number(form.amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setErr(isEn ? 'Enter a valid positive amount.' : 'يرجى إدخال مبلغ صحيح أكبر من صفر.');
      return;
    }
    if (form.beneficiary_name.trim().length < 2 || form.description.trim().length < 2) {
      setErr(isEn ? 'Beneficiary name and description are required.' : 'اسم المستفيد ووصف المصروف مطلوبان.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/admin/accounting/disbursements', {
        method: 'POST',
        headers: jsonHeaders,
        body: JSON.stringify({
          ...form,
          expense_category_id: activeCategoryObj?.id || null,
          amount: amt,
          client_id: form.client_id || null,
          case_id: form.case_id || null,
          contract_id: form.contract_id || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErr(data.error || 'Error creating disbursement');
        return;
      }
      onNotify(
        isEn
          ? `Disbursement voucher ${data.voucher_number} created.`
          : `تم إنشاء سند الصرف برقم ${data.voucher_number}.`
      );
      setForm((prev) => ({
        ...prev,
        beneficiary_entity: '',
        beneficiary_name: '',
        beneficiary_phone: '',
        description: '',
        amount: '',
        invoice_number: '',
        internal_notes: '',
        idempotency_key: genKey(),
      }));
      await Promise.all([loadDisbursements(), loadRecurringAndReports(), onRefreshParent()]);
      setSelectedDis(data);
    } finally {
      setSubmitting(false);
    }
  };

  const handleWorkflow = async (id: string, targetStatus: DisbursementStatus) => {
    if (['rejected', 'cancelled', 'reversed'].includes(targetStatus) && actionReason.trim().length < 3) {
      setErr(
        isEn
          ? 'Please enter a clear reason (minimum 3 characters) before rejecting, cancelling, or reversing.'
          : 'يرجى كتابة سبب واضح (3 أحرف على الأقل) قبل الرفض أو الإلغاء أو العكس.'
      );
      return;
    }
    setErr('');
    const res = await fetch(`/api/admin/accounting/disbursements/${id}/workflow`, {
      method: 'POST',
      headers: jsonHeaders,
      body: JSON.stringify({ targetStatus, reason: actionReason.trim() }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErr(data.error || 'Workflow error');
      return;
    }
    setActionReason('');
    onNotify(
      isEn
        ? `Voucher status updated to ${DISBURSEMENT_STATUS_LABELS[targetStatus]?.en}.`
        : `تم تحديث حالة السند إلى: ${DISBURSEMENT_STATUS_LABELS[targetStatus]?.ar}.`
    );
    await Promise.all([loadDisbursements(), loadRecurringAndReports(), onRefreshParent()]);
  };

  const handleUploadAttachment = async (disId: string, file: File) => {
    setUploadingId(disId);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('attachment_kind', uploadKind);
      const res = await fetch(`/api/admin/accounting/disbursements/${disId}/attachments`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
        body: fd,
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setErr(d.error || 'Upload failed');
        return;
      }
      onNotify(isEn ? 'Attachment uploaded and protected.' : 'تم رفع المرفق وحمايته برابط موقع.');
      await loadDisbursements();
    } finally {
      setUploadingId(null);
    }
  };

  const handleCreateRecurring = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    const amt = Number(recForm.expected_amount);
    if (!recForm.expense_name.trim() || !recForm.beneficiary_name.trim() || !Number.isFinite(amt) || amt <= 0) {
      setErr(isEn ? 'Fill expense name, beneficiary, and positive amount.' : 'يرجى إكمال اسم المصروف والمستفيد والمبلغ المتوقع.');
      return;
    }
    const res = await fetch('/api/admin/accounting/recurring', {
      method: 'POST',
      headers: jsonHeaders,
      body: JSON.stringify({
        ...recForm,
        expected_amount: amt,
        custom_interval_days: Number(recForm.custom_interval_days) || 30,
        alert_days_before: Number(recForm.alert_days_before) || 7,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErr(data.error || 'Error creating recurring expense');
      return;
    }
    onNotify(isEn ? 'Recurring expense schedule saved.' : 'تم حفظ جدول المصروف الدوري بنجاح.');
    setRecForm((prev) => ({ ...prev, expense_name: '', expected_amount: '', beneficiary_name: '', notes: '' }));
    await loadRecurringAndReports();
  };

  const handleTriggerRecurringRequest = async (id: string) => {
    setErr('');
    const res = await fetch(`/api/admin/accounting/recurring/${id}/create-request`, {
      method: 'POST',
      headers: jsonHeaders,
    });
    const data = await res.json();
    if (!res.ok) {
      setErr(data.error || 'Failed to generate request');
      return;
    }
    onNotify(
      isEn
        ? `Pending approval request ${data.voucher?.voucher_number} created (NOT auto-paid). Next due: ${data.nextDueDate}.`
        : `تم إنشاء طلب صرف بانتظار الاعتماد برقم ${data.voucher?.voucher_number} (لم يُسجّل مدفوعاً تلقائياً). الاستحقاق القادم: ${data.nextDueDate}.`
    );
    await Promise.all([loadDisbursements(), loadRecurringAndReports()]);
    setTab('disbursements');
  };

  // Safe Excel (.xlsx) Export with formula-injection sanitization
  const handleExportExcel = () => {
    if (!reportData) return;
    const wb = XLSX.utils.book_new();
    const s = reportData.summary;

    const kpiRows = [
      [sanitizeSpreadsheetCell('المؤشر / KPI'), sanitizeSpreadsheetCell(`القيمة (${repCurrency})`)],
      [sanitizeSpreadsheetCell('إجمالي المدفوع (كافة التصنيفات)'), sanitizeSpreadsheetCell(s.totalPaidAll)],
      [sanitizeSpreadsheetCell('إجمالي مصروفات الشركة التشغيلية (المكتب + الشركة)'), sanitizeSpreadsheetCell(s.totalFirmOperatingPaid)],
      [sanitizeSpreadsheetCell('إجمالي مصروفات العملاء والقضايا (منفصلة)'), sanitizeSpreadsheetCell(s.totalClientBillablePaid)],
      [sanitizeSpreadsheetCell('المصروفات الثابتة'), sanitizeSpreadsheetCell(s.totalFixedPaid)],
      [sanitizeSpreadsheetCell('المصروفات المتغيرة'), sanitizeSpreadsheetCell(s.totalVariablePaid)],
      [sanitizeSpreadsheetCell('مصروفات المكتب'), sanitizeSpreadsheetCell(s.byCategory.office)],
      [sanitizeSpreadsheetCell('مصروفات الشركة'), sanitizeSpreadsheetCell(s.byCategory.company)],
      [sanitizeSpreadsheetCell('مصروفات العملاء'), sanitizeSpreadsheetCell(s.byCategory.client)],
      [sanitizeSpreadsheetCell('مصروفات القضايا'), sanitizeSpreadsheetCell(s.byCategory.case)],
      [sanitizeSpreadsheetCell('طلبات بانتظار الاعتماد / الدفع'), sanitizeSpreadsheetCell(s.pendingApprovalAmount)],
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(kpiRows), 'KPI_Summary');

    const txRows = (reportData.rows || []).map((r: any) => ({
      Voucher_No: sanitizeSpreadsheetCell(r.voucher_number),
      Date: sanitizeSpreadsheetCell(r.disbursement_date),
      Category: sanitizeSpreadsheetCell(r.expense_category_name || r.expense_category_code),
      Type: sanitizeSpreadsheetCell(r.expense_type),
      Nature: sanitizeSpreadsheetCell(r.expense_nature),
      Cost_Center: sanitizeSpreadsheetCell(r.cost_center_name || ''),
      Beneficiary: sanitizeSpreadsheetCell(r.beneficiary_name),
      Client: sanitizeSpreadsheetCell(r.client_name || ''),
      Case: sanitizeSpreadsheetCell(r.case_title || ''),
      Amount: sanitizeSpreadsheetCell(Number(r.amount) || 0),
      Currency: sanitizeSpreadsheetCell(r.currency),
      Status: sanitizeSpreadsheetCell(r.status),
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(txRows), 'Disbursements');

    XLSX.writeFile(wb, `LawHammer_Accounting_Report_${repCurrency}_${new Date().toISOString().slice(0, 10)}.xlsx`);
    onNotify(isEn ? 'Excel report downloaded.' : 'تم تصدير التقرير المالي إلى Excel بنجاح.');
  };

  // Settings CRUD handlers
  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/accounting/categories', { method: 'POST', headers: jsonHeaders, body: JSON.stringify(newCat) });
    if (res.ok) {
      setNewCat({ name_ar: '', name_en: '', accounting_bucket: 'firm_operating' });
      onNotify(isEn ? 'Category added.' : 'تم إضافة التصنيف الرئيسي.');
      await loadMetadata();
    }
  };
  const handleAddType = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/accounting/expense-types', { method: 'POST', headers: jsonHeaders, body: JSON.stringify(newType) });
    if (res.ok) {
      setNewType((prev) => ({ ...prev, name_ar: '', name_en: '' }));
      onNotify(isEn ? 'Expense type added.' : 'تم إضافة نوع المصروف.');
      await loadMetadata();
    }
  };
  const handleAddCenter = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/accounting/cost-centers', { method: 'POST', headers: jsonHeaders, body: JSON.stringify(newCenter) });
    if (res.ok) {
      setNewCenter({ code: '', name_ar: '', name_en: '', description: '' });
      onNotify(isEn ? 'Cost center added.' : 'تم إضافة مركز التكلفة.');
      await loadMetadata();
    }
  };
  const handleSyncVoucherArtwork = async () => {
    const res = await fetch('/api/admin/accounting/receipt-voucher-asset/sync', { method: 'POST', headers: jsonHeaders });
    if (res.ok) {
      const d = await res.json();
      onNotify(d.synced ? (isEn ? 'Receipt voucher synced to Supabase Storage.' : 'تمت مزامنة قالب وصل القبض مع Supabase Storage.') : d.reason || 'Sync skipped.');
    }
  };

  const liveAmountNum = Number(form.amount) || 0;

  return (
    <div className="space-y-5">
      {/* Sub-navigation bar */}
      <div className="lh-no-print flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#161920] p-2">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'disbursements' as AccountingTab, icon: Wallet, ar: 'سندات الصرف المتقدمة', en: 'Disbursement Vouchers', show: true },
            { id: 'recurring' as AccountingTab, icon: CalendarClock, ar: 'المصروفات الدورية', en: 'Recurring Expenses', show: canReports },
            { id: 'reports' as AccountingTab, icon: BarChart3, ar: 'التقارير المالية (12 تقريراً)', en: 'Financial Reports (12)', show: canReports },
            { id: 'settings' as AccountingTab, icon: Settings2, ar: 'التصنيفات ومراكز التكلفة', en: 'Categories & Cost Centers', show: canSettings },
          ]
            .filter((t) => t.show)
            .map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  data-testid={`acct-tab-${t.id}`}
                  onClick={() => setTab(t.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                    tab === t.id ? 'bg-[#B89A62] text-[#111318] font-bold' : 'text-[#E8E6E1] hover:bg-white/5'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{isEn ? t.en : t.ar}</span>
                </button>
              );
            })}
        </div>
        <button
          type="button"
          onClick={() => void Promise.all([loadDisbursements(), loadRecurringAndReports()])}
          className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1.5 text-[11px] text-[#E8E6E1]/80 hover:border-[#B89A62] cursor-pointer"
        >
          <RefreshCw className="h-3 w-3" />
          <span>{isEn ? 'Refresh' : 'تحديث'}</span>
        </button>
      </div>

      {err && (
        <div role="alert" className="lh-no-print rounded-xl border border-red-400/40 bg-red-950/50 px-4 py-2.5 text-xs text-red-200 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{err}</span>
        </div>
      )}

      {loading && (
        <div className="rounded-xl border border-white/10 bg-[#161920] p-8 text-center text-xs text-[#E8E6E1]/70">
          {isEn ? 'Loading Accounting Module...' : 'جارٍ تحميل النظام المحاسبي...'}
        </div>
      )}

      {/* =================================================================
          TAB 1: ADVANCED DISBURSEMENTS
      ================================================================= */}
      {!loading && tab === 'disbursements' && (
        <div className="space-y-6">
          <div className="lh-no-print rounded-xl border border-amber-400/35 bg-amber-950/30 px-4 py-3 text-xs text-amber-100 flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
            <span>
              {isEn
                ? 'Accounting Control: Client, Case & Contract links are strictly OPTIONAL for Office and Company expenses. Client/Case expenses stay strictly separated from Firm Operating expenses. Paid entries require Director approval first and cannot be silently deleted.'
                : 'ضابط محاسبي مهم: ربط العميل أو القضية أو العقد اختياري تماماً لمصروفات المكتب والشركة. تُفصل مصروفات العملاء والقضايا محاسبياً عن مصروفات الشركة التشغيلية. لا يُرحّل أي سند كمدفوع قبل اعتماد المدير، ويُمنع حذف السندات المالية.'}
            </span>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            {/* Creation Form */}
            <form onSubmit={handleCreateDisbursement} className="lh-no-print xl:col-span-5 rounded-2xl border border-white/10 bg-[#161920] p-5 space-y-3.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-sm font-bold text-[#B89A62]">
                  <Wallet className="h-4 w-4" />
                  <span>{isEn ? 'New Disbursement Voucher' : 'إنشاء سند صرف جديد (LH-DIS)'}</span>
                </span>
              </div>

              {/* 4 Primary Category Selector Cards */}
              <div className="grid grid-cols-2 gap-2">
                {availableCategoryCodes.map((code) => {
                  const meta = EXPENSE_CATEGORY_META[code];
                  const active = form.expense_category_code === code;
                  return (
                    <button
                      key={code}
                      type="button"
                      data-testid={`cat-btn-${code}`}
                      onClick={() => handleSelectCategory(code)}
                      className={`rounded-lg border px-3 py-2 text-start transition cursor-pointer ${
                        active
                          ? 'border-[#B89A62] bg-[#B89A62]/20 text-white font-bold'
                          : 'border-white/10 bg-[#111318] text-[#E8E6E1]/80 hover:border-white/30'
                      }`}
                    >
                      <p className="text-[11.5px]">{isEn ? meta.en : meta.ar}</p>
                      <p className="text-[9.5px] text-[#E8E6E1]/60">
                        {meta.bucket === 'firm_operating'
                          ? isEn ? 'Firm Operating' : 'تشغيلي للشركة'
                          : isEn ? 'Client / Case' : 'خاص بعميل / قضية'}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'Expense Type' : 'نوع المصروف الفرعي'}</label>
                  <select
                    value={form.expense_type_id}
                    onChange={(e) => {
                      const picked = filteredTypesForForm.find((t) => t.id === e.target.value);
                      setForm({
                        ...form,
                        expense_type_id: e.target.value,
                        expense_type: picked?.name_ar || '',
                        expense_nature: (picked?.default_nature === 'fixed' ? 'fixed' : 'variable') as ExpenseNature,
                      });
                    }}
                    className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
                  >
                    <option value="">{isEn ? '— General / Custom —' : '— عام / مخصص —'}</option>
                    {filteredTypesForForm.map((et) => (
                      <option key={et.id} value={et.id}>
                        {isEn && et.name_en ? et.name_en : et.name_ar}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'Expense Nature (Independent)' : 'طبيعة المصروف (مستقلة)'}</label>
                  <select
                    value={form.expense_nature}
                    onChange={(e) => setForm({ ...form, expense_nature: e.target.value as ExpenseNature })}
                    className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
                  >
                    <option value="fixed">{isEn ? EXPENSE_NATURE_LABELS.fixed.en : EXPENSE_NATURE_LABELS.fixed.ar}</option>
                    <option value="variable">{isEn ? EXPENSE_NATURE_LABELS.variable.en : EXPENSE_NATURE_LABELS.variable.ar}</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'Date' : 'التاريخ'}</label>
                  <input
                    type="date"
                    value={form.disbursement_date}
                    onChange={(e) => setForm({ ...form, disbursement_date: e.target.value })}
                    className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
                  />
                </div>

                <div>
                  <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'Cost Center' : 'مركز التكلفة'}</label>
                  <select
                    value={form.cost_center_id}
                    onChange={(e) => setForm({ ...form, cost_center_id: e.target.value })}
                    className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
                  >
                    <option value="">{isEn ? '— Optional —' : '— اختياري —'}</option>
                    {costCenters.filter((c) => c.is_active === 1).map((cc) => (
                      <option key={cc.id} value={cc.id}>
                        {isEn && cc.name_en ? cc.name_en : cc.name_ar}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'Beneficiary Name *' : 'اسم المستفيد *'}</label>
                  <input
                    required
                    type="text"
                    value={form.beneficiary_name}
                    onChange={(e) => setForm({ ...form, beneficiary_name: e.target.value })}
                    className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
                  />
                </div>

                <div>
                  <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'Beneficiary Entity' : 'الجهة المستفيدة'}</label>
                  <input
                    type="text"
                    value={form.beneficiary_entity}
                    onChange={(e) => setForm({ ...form, beneficiary_entity: e.target.value })}
                    className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
                  />
                </div>

                <div>
                  <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'Beneficiary Phone (Optional)' : 'هاتف المستفيد (اختياري)'}</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={form.beneficiary_phone}
                    onChange={(e) => setForm({ ...form, beneficiary_phone: e.target.value })}
                    className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
                  />
                </div>

                <div>
                  <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'Invoice / Receipt No.' : 'رقم الفاتورة / الإيصال'}</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={form.invoice_number}
                    onChange={(e) => setForm({ ...form, invoice_number: e.target.value })}
                    className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
                  />
                </div>

                <div>
                  <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'Amount *' : 'المبلغ *'}</label>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    required
                    value={form.amount}
                    onChange={(e) => setForm({ ...form, amount: e.target.value })}
                    className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white font-mono"
                  />
                </div>

                <div>
                  <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'Currency' : 'العملة'}</label>
                  <select
                    value={form.currency}
                    onChange={(e) => setForm({ ...form, currency: e.target.value as CurrencyCode })}
                    className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
                  >
                    <option value="IQD">IQD</option>
                    <option value="USD">USD</option>
                  </select>
                </div>

                {liveAmountNum > 0 && (
                  <div className="sm:col-span-2 rounded-lg border border-[#B89A62]/30 bg-[#111318] p-2.5 text-[10.5px] text-[#B89A62] space-y-0.5">
                    <p>{amountToArabicWords(liveAmountNum, form.currency)}</p>
                    <p dir="ltr" className="text-[#E8E6E1]/70">{amountToEnglishWords(liveAmountNum, form.currency)}</p>
                  </div>
                )}

                <div>
                  <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'Payment Method' : 'طريقة الدفع'}</label>
                  <select
                    value={form.payment_method}
                    onChange={(e) => setForm({ ...form, payment_method: e.target.value as ExtendedPaymentMethod })}
                    className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
                  >
                    {Object.entries(EXTENDED_PAYMENT_METHOD_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {isEn ? v.en : v.ar}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'Cash Box / Bank Account' : 'الصندوق / الحساب المصرفي'}</label>
                  <input
                    type="text"
                    value={form.payment_account}
                    onChange={(e) => setForm({ ...form, payment_account: e.target.value })}
                    placeholder={isEn ? 'Main Cash Box / Bank' : 'الصندوق الرئيسي / مصرف...'}
                    className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
                  />
                </div>

                {/* STRICTLY OPTIONAL Client / Case / Contract Links */}
                <div className="sm:col-span-2 rounded-lg border border-white/10 bg-[#111318]/80 p-3 space-y-2">
                  <p className="text-[10.5px] font-bold text-[#B89A62]">
                    {isEn
                      ? 'Optional Client / Case / Contract Link (NOT required for Office/Company)'
                      : 'ربط اختياري بعميل أو قضية أو عقد (غير مطلوب لمصروفات المكتب والشركة)'}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <select
                      value={form.client_id}
                      onChange={(e) => setForm({ ...form, client_id: e.target.value, contract_id: '' })}
                      className="rounded border border-white/15 bg-[#161920] px-2 py-1.5 text-[11px] text-white"
                    >
                      <option value="">{isEn ? '— No Client —' : '— دون عميل —'}</option>
                      {clients.map((c) => (
                        <option key={c.id} value={c.id}>{c.full_name}</option>
                      ))}
                    </select>
                    <select
                      value={form.case_id}
                      onChange={(e) => setForm({ ...form, case_id: e.target.value })}
                      className="rounded border border-white/15 bg-[#161920] px-2 py-1.5 text-[11px] text-white"
                    >
                      <option value="">{isEn ? '— No Case —' : '— دون قضية —'}</option>
                      {casesList.map((lc) => (
                        <option key={lc.id} value={lc.id}>{lc.title}</option>
                      ))}
                    </select>
                    <select
                      value={form.contract_id}
                      onChange={(e) => setForm({ ...form, contract_id: e.target.value })}
                      className="rounded border border-white/15 bg-[#161920] px-2 py-1.5 text-[11px] text-white"
                    >
                      <option value="">{isEn ? '— No Contract —' : '— دون عقد —'}</option>
                      {contracts
                        .filter((ct) => !form.client_id || ct.client_id === form.client_id)
                        .map((ct) => (
                          <option key={ct.id} value={ct.id}>{ct.contract_number || ct.title}</option>
                        ))}
                    </select>
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'Expense Description *' : 'وصف المصروف والبيان *'}</label>
                  <textarea
                    rows={2}
                    required
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'Internal Notes' : 'ملاحظات داخلية'}</label>
                  <input
                    type="text"
                    value={form.internal_notes}
                    onChange={(e) => setForm({ ...form, internal_notes: e.target.value })}
                    className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white"
                  />
                </div>

                <label className="sm:col-span-2 flex items-center gap-2 text-[#E8E6E1] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.submit_for_approval}
                    onChange={(e) => setForm({ ...form, submit_for_approval: e.target.checked })}
                    className="accent-[#B89A62]"
                  />
                  <span>{isEn ? 'Submit immediately for approval (Pending Approval)' : 'إرسال مباشر للمراجعة والاعتماد (بانتظار الاعتماد)'}</span>
                </label>
              </div>

              <button
                type="submit"
                disabled={submitting}
                data-testid="btn-submit-disbursement"
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#B89A62] py-2.5 text-xs font-bold text-[#111318] hover:bg-[#cbb07d] disabled:opacity-50 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>{submitting ? '...' : isEn ? 'Save Disbursement Voucher' : 'حفظ سند الصرف برقم تسلسلي'}</span>
              </button>
            </form>

            {/* Filter & List Column */}
            <div className="lh-no-print xl:col-span-7 space-y-3">
              <div className="rounded-xl border border-white/10 bg-[#161920] p-3 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                <div className="relative col-span-2 sm:col-span-2">
                  <Search className="pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#B89A62]" />
                  <input
                    value={fSearch}
                    onChange={(e) => setFSearch(e.target.value)}
                    placeholder={isEn ? 'Search voucher, beneficiary, invoice...' : 'بحث: رقم سند، مستفيد، فاتورة...'}
                    className="w-full rounded-lg border border-white/15 bg-[#111318] ps-8 pe-2.5 py-1.5 text-white"
                  />
                </div>
                <select value={fCat} onChange={(e) => setFCat(e.target.value)} className="rounded-lg border border-white/15 bg-[#111318] px-2 py-1.5 text-white">
                  <option value="all">{isEn ? 'All Categories' : 'كل التصنيفات'}</option>
                  <option value="office">{isEn ? 'Office' : 'المكتب'}</option>
                  <option value="company">{isEn ? 'Company' : 'الشركة'}</option>
                  <option value="client">{isEn ? 'Client' : 'العملاء'}</option>
                  <option value="case">{isEn ? 'Case' : 'القضايا'}</option>
                </select>
                <select value={fNature} onChange={(e) => setFNature(e.target.value)} className="rounded-lg border border-white/15 bg-[#111318] px-2 py-1.5 text-white">
                  <option value="all">{isEn ? 'Fixed & Variable' : 'ثابت ومتغير'}</option>
                  <option value="fixed">{isEn ? 'Fixed' : 'ثابت'}</option>
                  <option value="variable">{isEn ? 'Variable' : 'متغير'}</option>
                </select>
                <select value={fStatus} onChange={(e) => setFStatus(e.target.value)} className="rounded-lg border border-white/15 bg-[#111318] px-2 py-1.5 text-white">
                  <option value="all">{isEn ? 'All Statuses' : 'كل الحالات'}</option>
                  {Object.entries(DISBURSEMENT_STATUS_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>{isEn ? v.en : v.ar}</option>
                  ))}
                </select>
                <select value={fCur} onChange={(e) => setFCur(e.target.value)} className="rounded-lg border border-white/15 bg-[#111318] px-2 py-1.5 text-white">
                  <option value="all">IQD & USD</option>
                  <option value="IQD">IQD</option>
                  <option value="USD">USD</option>
                </select>
                <input type="date" value={fFrom} onChange={(e) => setFFrom(e.target.value)} className="rounded-lg border border-white/15 bg-[#111318] px-2 py-1.5 text-white" />
                <input type="date" value={fTo} onChange={(e) => setFTo(e.target.value)} className="rounded-lg border border-white/15 bg-[#111318] px-2 py-1.5 text-white" />
              </div>

              <div className="space-y-2.5 max-h-[680px] overflow-y-auto pe-1">
                {disbursements.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-white/15 p-10 text-center text-xs text-[#E8E6E1]/60">
                    {isEn ? 'No disbursement vouchers match the current filters.' : 'لا توجد سندات صرف مطابقة للبحث الحالي.'}
                  </div>
                ) : (
                  disbursements.map((d) => {
                    const stMeta = DISBURSEMENT_STATUS_LABELS[d.status as DisbursementStatus];
                    const badgeClass =
                      d.status === 'paid'
                        ? 'bg-emerald-900/60 text-emerald-300'
                        : d.status === 'approved'
                        ? 'bg-sky-900/60 text-sky-200'
                        : d.status === 'rejected' || d.status === 'cancelled' || d.status === 'reversed'
                        ? 'bg-red-900/60 text-red-300'
                        : 'bg-amber-900/50 text-amber-200';
                    return (
                      <div
                        key={d.id}
                        className={`rounded-xl border p-4 space-y-2 text-xs ${
                          selectedDis?.id === d.id ? 'border-[#B89A62] bg-[#1A1E27]' : 'border-white/10 bg-[#161920]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span dir="ltr" className="font-mono font-bold text-[#B89A62]">{d.voucher_number}</span>
                            <span className={`rounded px-2 py-0.5 text-[10px] font-bold ${badgeClass}`}>
                              {isEn ? stMeta?.en || d.status : stMeta?.ar || d.status}
                            </span>
                            <span className="rounded border border-white/15 px-1.5 py-0.5 text-[10px] text-[#E8E6E1]/80">
                              {d.expense_category_name || d.expense_category_code}
                            </span>
                            <span className="rounded border border-[#B89A62]/30 px-1.5 py-0.5 text-[10px] text-[#B89A62]">
                              {d.expense_nature === 'fixed' ? (isEn ? 'Fixed' : 'ثابت') : isEn ? 'Variable' : 'متغير'}
                            </span>
                          </div>
                          <span dir="ltr" className="font-mono font-bold text-white">{formatMoney(d.amount, d.currency)}</span>
                        </div>

                        <p className="text-[#E8E6E1]/80">
                          <strong className="text-white">{d.beneficiary_name}</strong> · {d.expense_type} · {d.disbursement_date}
                          {d.client_name ? ` · ${isEn ? 'Client:' : 'العميل:'} ${d.client_name}` : ''}
                          {d.case_title ? ` · ${isEn ? 'Case:' : 'القضية:'} ${d.case_title}` : ''}
                        </p>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {(d.attachments || []).map((att: any) => (
                              <a
                                key={att.id}
                                href={att.signedUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded bg-emerald-900/50 px-2 py-0.5 text-[10px] text-emerald-300 hover:underline"
                              >
                                <ExternalLink className="h-3 w-3" />
                                <span>{att.attachment_kind === 'gov_receipt' ? (isEn ? 'Gov Receipt' : 'إيصال حكومي') : att.original_name}</span>
                              </a>
                            ))}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <select
                              value={uploadKind}
                              onChange={(e) => setUploadKind(e.target.value as any)}
                              className="rounded border border-white/10 bg-[#111318] px-1.5 py-1 text-[10px] text-[#E8E6E1]"
                            >
                              <option value="gov_receipt">{isEn ? 'Gov Receipt' : 'إيصال حكومي'}</option>
                              <option value="invoice">{isEn ? 'Invoice' : 'فاتورة'}</option>
                              <option value="supporting">{isEn ? 'Supporting' : 'مستند داعم'}</option>
                              <option value="signed_voucher">{isEn ? 'Signed Voucher' : 'سند موقع'}</option>
                            </select>
                            <label className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1 text-[10.5px] text-[#E8E6E1] hover:border-[#B89A62] cursor-pointer">
                              <FileUp className="h-3 w-3 text-[#B89A62]" />
                              <span>{uploadingId === d.id ? '...' : isEn ? 'Attach' : 'إرفاق'}</span>
                              <input
                                type="file"
                                accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (f) void handleUploadAttachment(d.id, f);
                                  e.target.value = '';
                                }}
                              />
                            </label>
                            <button
                              type="button"
                              onClick={() => setSelectedDis(d)}
                              className="rounded-lg border border-[#B89A62]/40 px-2.5 py-1 text-[10.5px] font-semibold text-[#B89A62] hover:bg-[#B89A62]/15 cursor-pointer"
                            >
                              {isEn ? 'Workflow / Print' : 'إدارة / طباعة'}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* Selected Disbursement Workflow & Official A4 Print Preview */}
          {selectedDis && (
            <div className="space-y-4 rounded-2xl border border-[#B89A62]/30 bg-[#161920] p-5">
              <div className="lh-no-print flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
                <div className="flex flex-wrap items-center gap-2">
                  {selectedDis.status === 'draft' && (
                    <button
                      type="button"
                      onClick={() => void handleWorkflow(selectedDis.id, 'pending_approval')}
                      className="rounded-lg border border-[#B89A62]/50 px-3 py-1.5 text-xs text-[#B89A62] cursor-pointer"
                    >
                      {isEn ? 'Submit for Approval' : 'إرسال للاعتماد'}
                    </button>
                  )}
                  {canReview && ['draft', 'pending_approval'].includes(selectedDis.status) && (
                    <button
                      type="button"
                      onClick={() => void handleWorkflow(selectedDis.id, 'reviewed')}
                      className="rounded-lg bg-indigo-700 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                    >
                      {isEn ? 'Mark Reviewed' : 'تأكيد المراجعة المحاسبية'}
                    </button>
                  )}
                  {canApprove && ['draft', 'pending_approval', 'reviewed'].includes(selectedDis.status) && (
                    <button
                      type="button"
                      onClick={() => void handleWorkflow(selectedDis.id, 'approved')}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#B89A62] px-3 py-1.5 text-xs font-bold text-[#111318] cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>{isEn ? 'Approve Disbursement' : 'اعتماد المدير'}</span>
                    </button>
                  )}
                  {canPay && selectedDis.status === 'approved' && (
                    <button
                      type="button"
                      onClick={() => void handleWorkflow(selectedDis.id, 'paid')}
                      className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                    >
                      {isEn ? 'Mark Paid & Post Entry' : 'تسجيل الدفع وترحيل القيد'}
                    </button>
                  )}
                </div>

                {(canApprove || canReverse) && !['cancelled', 'reversed'].includes(selectedDis.status) && (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={actionReason}
                      onChange={(e) => setActionReason(e.target.value)}
                      placeholder={isEn ? 'Mandatory reason (reject/cancel/reverse)...' : 'السبب الإلزامي (رفض / إلغاء / عكس)...'}
                      className="rounded-lg border border-red-400/30 bg-[#111318] px-3 py-1.5 text-xs text-white"
                    />
                    {canApprove && ['pending_approval', 'reviewed'].includes(selectedDis.status) && (
                      <button
                        type="button"
                        onClick={() => void handleWorkflow(selectedDis.id, 'rejected')}
                        className="inline-flex items-center gap-1 rounded-lg bg-red-900 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>{isEn ? 'Reject' : 'رفض'}</span>
                      </button>
                    )}
                    {canReverse && selectedDis.status === 'paid' && (
                      <button
                        type="button"
                        onClick={() => void handleWorkflow(selectedDis.id, 'reversed')}
                        className="inline-flex items-center gap-1 rounded-lg bg-red-800 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>{isEn ? 'Reverse Paid Voucher' : 'عكس السند بقيد عكسي'}</span>
                      </button>
                    )}
                    {canReverse && selectedDis.status !== 'paid' && (
                      <button
                        type="button"
                        onClick={() => void handleWorkflow(selectedDis.id, 'cancelled')}
                        className="rounded-lg bg-red-800 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                      >
                        {isEn ? 'Cancel' : 'إلغاء'}
                      </button>
                    )}
                  </div>
                )}
              </div>

              <DocumentA4Preview
                title={selectedDis.language === 'en' ? 'DISBURSEMENT VOUCHER' : 'سند صرف – DISBURSEMENT VOUCHER'}
                referenceNumber={selectedDis.voucher_number}
                documentDate={selectedDis.disbursement_date}
                language={selectedDis.language || 'ar'}
                useLetterhead={useLetterhead}
                onToggleLetterhead={setUseLetterhead}
                showStamp={selectedDis.status === 'approved' || selectedDis.status === 'paid'}
                internalVoucherWarning
                statusLabel={
                  selectedDis.language === 'en'
                    ? DISBURSEMENT_STATUS_LABELS[selectedDis.status as DisbursementStatus]?.en
                    : DISBURSEMENT_STATUS_LABELS[selectedDis.status as DisbursementStatus]?.ar
                }
                signatureRight={{ role: selectedDis.language === 'en' ? 'Receiver Signature' : 'توقيع المستلم', name: selectedDis.beneficiary_name }}
                signatureCenter={{ role: selectedDis.language === 'en' ? 'Accountant' : 'توقيع المحاسب', name: selectedDis.executed_by_name }}
                signatureLeft={{ role: selectedDis.language === 'en' ? 'Managing Director' : 'توقيع المدير العام', name: selectedDis.approved_by_name || '' }}
              >
                <div className="space-y-3 text-[11.5px]">
                  <div className="grid grid-cols-2 gap-3 rounded border border-[#B89A62]/60 bg-[#F7F5F0] p-3">
                    <div>
                      <p className="text-[10px] text-[#292D33]/70">{selectedDis.language === 'en' ? 'Category / Nature' : 'التصنيف وطبيعة المصروف'}</p>
                      <p className="font-bold text-[#0F223D]">
                        {selectedDis.expense_category_name || selectedDis.expense_category_code} ·{' '}
                        {selectedDis.expense_nature === 'fixed'
                          ? selectedDis.language === 'en' ? 'Fixed' : 'ثابت'
                          : selectedDis.language === 'en' ? 'Variable' : 'متغير'}
                      </p>
                    </div>
                    <div className="text-end">
                      <p className="text-[10px] text-[#292D33]/70">{selectedDis.language === 'en' ? 'Disbursed Amount' : 'المبلغ رقماً'}</p>
                      <p dir="ltr" className="font-mono text-base font-extrabold text-[#0F223D]">
                        {formatMoney(selectedDis.amount, selectedDis.currency)}
                      </p>
                    </div>
                  </div>

                  <table className="w-full border-collapse text-[11.5px]">
                    <tbody>
                      <tr>
                        <td className="border border-[#D8D3C8] bg-[#F7F5F0] px-3 py-1.5 font-bold w-44">{selectedDis.language === 'en' ? 'Amount in Words' : 'المبلغ كتابةً'}</td>
                        <td className="border border-[#D8D3C8] px-3 py-1.5">{selectedDis.language === 'en' ? selectedDis.amount_words_en : selectedDis.amount_words_ar}</td>
                      </tr>
                      <tr>
                        <td className="border border-[#D8D3C8] bg-[#F7F5F0] px-3 py-1.5 font-bold">{selectedDis.language === 'en' ? 'Beneficiary' : 'المستفيد'}</td>
                        <td className="border border-[#D8D3C8] px-3 py-1.5">
                          {selectedDis.beneficiary_name}
                          {selectedDis.beneficiary_entity ? ` — ${selectedDis.beneficiary_entity}` : ''}
                          {selectedDis.beneficiary_phone ? ` (${selectedDis.beneficiary_phone})` : ''}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-[#D8D3C8] bg-[#F7F5F0] px-3 py-1.5 font-bold">{selectedDis.language === 'en' ? 'Expense Type' : 'نوع المصروف'}</td>
                        <td className="border border-[#D8D3C8] px-3 py-1.5">{selectedDis.expense_type}</td>
                      </tr>
                      <tr>
                        <td className="border border-[#D8D3C8] bg-[#F7F5F0] px-3 py-1.5 font-bold">{selectedDis.language === 'en' ? 'Payment Method / Account' : 'طريقة الدفع والحساب'}</td>
                        <td className="border border-[#D8D3C8] px-3 py-1.5">
                          {selectedDis.language === 'en'
                            ? EXTENDED_PAYMENT_METHOD_LABELS[selectedDis.payment_method as ExtendedPaymentMethod]?.en || selectedDis.payment_method
                            : EXTENDED_PAYMENT_METHOD_LABELS[selectedDis.payment_method as ExtendedPaymentMethod]?.ar || selectedDis.payment_method}
                          {selectedDis.payment_account ? ` — ${selectedDis.payment_account}` : ''}
                        </td>
                      </tr>
                      {selectedDis.cost_center_name && (
                        <tr>
                          <td className="border border-[#D8D3C8] bg-[#F7F5F0] px-3 py-1.5 font-bold">{selectedDis.language === 'en' ? 'Cost Center' : 'مركز التكلفة'}</td>
                          <td className="border border-[#D8D3C8] px-3 py-1.5">{selectedDis.cost_center_name}</td>
                        </tr>
                      )}
                      {selectedDis.invoice_number && (
                        <tr>
                          <td className="border border-[#D8D3C8] bg-[#F7F5F0] px-3 py-1.5 font-bold">{selectedDis.language === 'en' ? 'Invoice / Doc No.' : 'رقم الفاتورة / المستند الداعم'}</td>
                          <td dir="ltr" className="border border-[#D8D3C8] px-3 py-1.5 font-mono text-start">{selectedDis.invoice_number}</td>
                        </tr>
                      )}
                      {/* Show optional Client/Case/Contract ONLY when linked */}
                      {selectedDis.client_name && (
                        <tr>
                          <td className="border border-[#D8D3C8] bg-[#F7F5F0] px-3 py-1.5 font-bold">{selectedDis.language === 'en' ? 'Linked Client' : 'العميل المرتبط'}</td>
                          <td className="border border-[#D8D3C8] px-3 py-1.5">{selectedDis.client_name}</td>
                        </tr>
                      )}
                      {selectedDis.case_title && (
                        <tr>
                          <td className="border border-[#D8D3C8] bg-[#F7F5F0] px-3 py-1.5 font-bold">{selectedDis.language === 'en' ? 'Linked Case' : 'القضية المرتبطة'}</td>
                          <td className="border border-[#D8D3C8] px-3 py-1.5">{selectedDis.case_title}</td>
                        </tr>
                      )}
                      {selectedDis.contract_number && (
                        <tr>
                          <td className="border border-[#D8D3C8] bg-[#F7F5F0] px-3 py-1.5 font-bold">{selectedDis.language === 'en' ? 'Linked Contract' : 'العقد المرتبط'}</td>
                          <td dir="ltr" className="border border-[#D8D3C8] px-3 py-1.5 font-mono text-start">{selectedDis.contract_number}</td>
                        </tr>
                      )}
                      <tr>
                        <td className="border border-[#D8D3C8] bg-[#F7F5F0] px-3 py-1.5 font-bold">{selectedDis.language === 'en' ? 'Description' : 'البيان / وصف المصروف'}</td>
                        <td className="border border-[#D8D3C8] px-3 py-1.5 leading-relaxed">{selectedDis.description}</td>
                      </tr>
                    </tbody>
                  </table>

                  {(selectedDis.rejected_reason || selectedDis.cancel_reason) && (
                    <div className="rounded border border-red-400 bg-red-50 px-3 py-2 text-[11px] font-bold text-red-900">
                      {selectedDis.rejected_reason
                        ? `${selectedDis.language === 'en' ? 'Rejection Reason:' : 'سبب الرفض:'} ${selectedDis.rejected_reason}`
                        : `${selectedDis.language === 'en' ? 'Cancellation / Reversal Reason:' : 'سبب الإلغاء / العكس:'} ${selectedDis.cancel_reason}`}
                    </div>
                  )}
                </div>
              </DocumentA4Preview>
            </div>
          )}
        </div>
      )}

      {/* =================================================================
          TAB 2: RECURRING EXPENSES (Never auto-posts paid!)
      ================================================================= */}
      {!loading && tab === 'recurring' && canReports && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <form onSubmit={handleCreateRecurring} className="xl:col-span-5 rounded-2xl border border-white/10 bg-[#161920] p-5 space-y-3 text-xs">
            <h3 className="font-bold text-sm text-[#B89A62] flex items-center gap-2">
              <CalendarClock className="h-4 w-4" />
              <span>{isEn ? 'Add Recurring Expense Schedule' : 'جدولة مصروف دوري جديد'}</span>
            </h3>
            <p className="text-[11px] text-[#E8E6E1]/70">
              {isEn
                ? 'Recurring schedules send alerts and generate PENDING APPROVAL requests only. They NEVER post paid transactions automatically.'
                : 'المصروفات الدورية تُرسل تنبيهات وتنشئ طلبات صرف بانتظار الاعتماد فقط — لا يُرحّل أي مصروف مدفوع تلقائياً.'}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input required placeholder={isEn ? 'Expense Name *' : 'اسم المصروف (إيجار، إنترنت...) *'} value={recForm.expense_name} onChange={(e) => setRecForm({ ...recForm, expense_name: e.target.value })} className="sm:col-span-2 rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white" />
              <select value={recForm.category_id} onChange={(e) => setRecForm({ ...recForm, category_id: e.target.value })} className="rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white">
                <option value="">{isEn ? 'Office (Default)' : 'مصروفات المكتب (افتراضي)'}</option>
                {categories.filter((c) => c.accounting_bucket === 'firm_operating').map((c) => (
                  <option key={c.id} value={c.id}>{isEn && c.name_en ? c.name_en : c.name_ar}</option>
                ))}
              </select>
              <select value={recForm.expense_nature} onChange={(e) => setRecForm({ ...recForm, expense_nature: e.target.value as ExpenseNature })} className="rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white">
                <option value="fixed">{isEn ? 'Fixed' : 'ثابت'}</option>
                <option value="variable">{isEn ? 'Variable' : 'متغير'}</option>
              </select>
              <input required type="number" min="1" step="any" placeholder={isEn ? 'Expected Amount *' : 'المبلغ المتوقع *'} value={recForm.expected_amount} onChange={(e) => setRecForm({ ...recForm, expected_amount: e.target.value })} className="rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white font-mono" />
              <select value={recForm.currency} onChange={(e) => setRecForm({ ...recForm, currency: e.target.value as CurrencyCode })} className="rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white">
                <option value="IQD">IQD</option>
                <option value="USD">USD</option>
              </select>
              <input required placeholder={isEn ? 'Beneficiary *' : 'المستفيد *'} value={recForm.beneficiary_name} onChange={(e) => setRecForm({ ...recForm, beneficiary_name: e.target.value })} className="rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white" />
              <input placeholder={isEn ? 'Account / Box' : 'الحساب المالي / الصندوق'} value={recForm.financial_account} onChange={(e) => setRecForm({ ...recForm, financial_account: e.target.value })} className="rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white" />
              <select value={recForm.interval_type} onChange={(e) => setRecForm({ ...recForm, interval_type: e.target.value as RecurrenceInterval })} className="rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white">
                {Object.entries(RECURRENCE_INTERVAL_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{isEn ? v.en : v.ar}</option>
                ))}
              </select>
              {recForm.interval_type === 'custom_days' ? (
                <input type="number" min="1" value={recForm.custom_interval_days} onChange={(e) => setRecForm({ ...recForm, custom_interval_days: e.target.value })} placeholder={isEn ? 'Days' : 'عدد الأيام'} className="rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white font-mono" />
              ) : (
                <input type="number" min="0" value={recForm.alert_days_before} onChange={(e) => setRecForm({ ...recForm, alert_days_before: e.target.value })} placeholder={isEn ? 'Alert Days Before' : 'التنبيه قبل (أيام)'} className="rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white font-mono" />
              )}
              <div className="sm:col-span-2">
                <label className="block text-[#E8E6E1]/80 mb-1">{isEn ? 'Next Due Date' : 'تاريخ الاستحقاق القادم'}</label>
                <input type="date" value={recForm.next_due_date} onChange={(e) => setRecForm({ ...recForm, next_due_date: e.target.value })} className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white" />
              </div>
              <input placeholder={isEn ? 'Notes' : 'ملاحظات'} value={recForm.notes} onChange={(e) => setRecForm({ ...recForm, notes: e.target.value })} className="sm:col-span-2 rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-white" />
            </div>
            <button type="submit" className="w-full rounded-lg bg-[#B89A62] py-2.5 text-xs font-bold text-[#111318] cursor-pointer">
              {isEn ? 'Save Recurring Schedule' : 'حفظ المصروف الدوري'}
            </button>
          </form>

          <div className="xl:col-span-7 space-y-2.5">
            {recurring.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/15 p-10 text-center text-xs text-[#E8E6E1]/60">
                {isEn ? 'No recurring expenses configured yet.' : 'لا توجد مصروفات دورية مجدولة بعد.'}
              </div>
            ) : (
              recurring.map((r) => {
                const state = r.dueStatus?.state;
                const badgeCls =
                  state === 'overdue'
                    ? 'bg-red-900/70 text-red-200 border-red-400/40'
                    : state === 'due_soon'
                    ? 'bg-amber-900/70 text-amber-200 border-amber-400/40'
                    : 'bg-emerald-900/40 text-emerald-200 border-emerald-400/30';
                return (
                  <div key={r.id} className="rounded-xl border border-white/10 bg-[#161920] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-white">{r.expense_name}</span>
                        <span className={`rounded border px-2 py-0.5 text-[10px] font-bold ${badgeCls}`}>
                          {state === 'overdue'
                            ? isEn ? `Overdue (${Math.abs(r.dueStatus.daysRemaining)}d)` : `متأخر (${Math.abs(r.dueStatus.daysRemaining)} يوم)`
                            : state === 'due_soon'
                            ? isEn ? `Due Soon (${r.dueStatus.daysRemaining}d)` : `قريب الاستحقاق (${r.dueStatus.daysRemaining} يوم)`
                            : isEn ? `Upcoming (${r.dueStatus.daysRemaining}d)` : `قادم (${r.dueStatus.daysRemaining} يوم)`}
                        </span>
                      </div>
                      <p className="text-[#E8E6E1]/70">
                        {r.beneficiary_name} · {isEn ? RECURRENCE_INTERVAL_LABELS[r.interval_type as RecurrenceInterval]?.en : RECURRENCE_INTERVAL_LABELS[r.interval_type as RecurrenceInterval]?.ar} ·{' '}
                        <span dir="ltr" className="font-mono text-[#B89A62]">{r.next_due_date}</span> ·{' '}
                        <strong className="font-mono text-white">{formatMoney(r.expected_amount, r.currency)}</strong>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleTriggerRecurringRequest(r.id)}
                      className="rounded-lg bg-[#B89A62] px-3 py-1.5 text-[11px] font-bold text-[#111318] hover:bg-[#cbb07d] cursor-pointer"
                    >
                      {isEn ? 'Create Pending Request' : 'إنشاء طلب صرف للمراجعة'}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* =================================================================
          TAB 3: ACCOUNTING DASHBOARD & 12 FINANCIAL REPORTS
      ================================================================= */}
      {!loading && tab === 'reports' && canReports && reportData && (
        <div className="space-y-5">
          {/* Controls */}
          <div className="lh-no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#161920] p-3.5 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <select value={repCurrency} onChange={(e) => setRepCurrency(e.target.value as CurrencyCode)} className="rounded-lg border border-white/15 bg-[#111318] px-3 py-1.5 text-white font-mono">
                <option value="IQD">IQD</option>
                <option value="USD">USD</option>
              </select>
              <input type="date" value={repFrom} onChange={(e) => setRepFrom(e.target.value)} className="rounded-lg border border-white/15 bg-[#111318] px-2.5 py-1.5 text-white" />
              <input type="date" value={repTo} onChange={(e) => setRepTo(e.target.value)} className="rounded-lg border border-white/15 bg-[#111318] px-2.5 py-1.5 text-white" />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleExportExcel}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#B89A62]/50 bg-[#111318] px-3 py-1.5 font-bold text-[#B89A62] hover:bg-[#B89A62]/15 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{isEn ? 'Export Excel (.xlsx)' : 'تصدير Excel'}</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#B89A62] px-3 py-1.5 font-bold text-[#111318] cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>{isEn ? 'Print / PDF' : 'طباعة / PDF'}</span>
              </button>
            </div>
          </div>

          {/* KPI Cards */}
          <div className="lh-no-print grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3 text-xs">
            {[
              { label: isEn ? 'Firm Operating (Paid)' : 'مصروفات الشركة التشغيلية', val: reportData.summary.totalFirmOperatingPaid, color: 'text-[#B89A62]' },
              { label: isEn ? 'Client/Case (Separate)' : 'مصروفات العملاء والقضايا', val: reportData.summary.totalClientBillablePaid, color: 'text-sky-300' },
              { label: isEn ? 'Fixed Expenses' : 'المصروفات الثابتة', val: reportData.summary.totalFixedPaid, color: 'text-white' },
              { label: isEn ? 'Variable Expenses' : 'المصروفات المتغيرة', val: reportData.summary.totalVariablePaid, color: 'text-white' },
              { label: isEn ? 'Pending Approval' : 'بانتظار الاعتماد / الدفع', val: reportData.summary.pendingApprovalAmount, color: 'text-amber-300' },
              { label: isEn ? 'Office' : 'المكتب', val: reportData.summary.byCategory.office, color: 'text-[#E8E6E1]' },
              { label: isEn ? 'Company' : 'الشركة', val: reportData.summary.byCategory.company, color: 'text-[#E8E6E1]' },
              { label: isEn ? 'Clients' : 'العملاء', val: reportData.summary.byCategory.client, color: 'text-sky-200' },
              { label: isEn ? 'Cases' : 'القضايا', val: reportData.summary.byCategory.case, color: 'text-sky-200' },
              { label: isEn ? 'Total Paid All' : 'الإجمالي المدفوع', val: reportData.summary.totalPaidAll, color: 'text-emerald-300' },
            ].map((kpi) => (
              <div key={kpi.label} className="rounded-xl border border-white/10 bg-[#161920] p-3.5 space-y-1">
                <p className="text-[10.5px] text-[#E8E6E1]/65">{kpi.label}</p>
                <p dir="ltr" className={`font-mono text-sm font-bold ${kpi.color}`}>
                  {formatMoney(kpi.val, repCurrency)}
                </p>
              </div>
            ))}
          </div>

          {/* Visual Charts (Recharts) */}
          <div className="lh-no-print grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-8 rounded-2xl border border-white/10 bg-[#161920] p-4 space-y-2">
              <p className="text-xs font-bold text-[#B89A62]">
                {isEn ? 'Monthly Firm Operating vs Client/Case Expenses' : 'المقارنة الشهرية: التشغيلي مقابل العملاء والقضايا'}
              </p>
              <div className="h-56 w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={reportData.summary.byMonth}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#2D323E" />
                    <XAxis dataKey="month" stroke="#9CA3AF" fontSize={11} />
                    <YAxis stroke="#9CA3AF" fontSize={11} />
                    <Tooltip contentStyle={{ backgroundColor: '#111318', borderColor: '#B89A62', fontSize: 12 }} />
                    <Bar dataKey="firmOperating" name={isEn ? 'Firm Operating' : 'تشغيلي الشركة'} fill="#B89A62" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="clientBillable" name={isEn ? 'Client / Case' : 'العملاء والقضايا'} fill="#38BDF8" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div className="lg:col-span-4 rounded-2xl border border-white/10 bg-[#161920] p-4 space-y-2">
              <p className="text-xs font-bold text-[#B89A62]">
                {isEn ? 'Fixed vs Variable Split' : 'توزيع الثابت مقابل المتغير'}
              </p>
              <div className="h-56 w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={[
                        { name: isEn ? 'Fixed' : 'ثابتة', value: reportData.summary.totalFixedPaid || 0 },
                        { name: isEn ? 'Variable' : 'متغيرة', value: reportData.summary.totalVariablePaid || 0 },
                      ]}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      outerRadius={72}
                      label
                    >
                      <Cell fill="#B89A62" />
                      <Cell fill="#64748B" />
                    </Pie>
                    <Tooltip contentStyle={{ backgroundColor: '#111318', borderColor: '#B89A62', fontSize: 12 }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* 12 Reports Switcher */}
          <div className="lh-no-print flex flex-wrap gap-1.5">
            {REPORT_DEFS.map((rd) => (
              <button
                key={rd.id}
                type="button"
                onClick={() => setActiveReport(rd.id)}
                className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer ${
                  activeReport === rd.id
                    ? 'bg-[#B89A62] text-[#111318] font-bold'
                    : 'bg-[#161920] border border-white/10 text-[#E8E6E1] hover:border-[#B89A62]/40'
                }`}
              >
                {isEn ? rd.en : rd.ar}
              </button>
            ))}
          </div>

          {/* Printable Official Report on A4 Letterhead */}
          <DocumentA4Preview
            title={
              isEn
                ? REPORT_DEFS.find((r) => r.id === activeReport)?.en || 'Financial Report'
                : `تقرير مالي — ${REPORT_DEFS.find((r) => r.id === activeReport)?.ar || ''}`
            }
            referenceNumber={`LH-RPT-${new Date().getFullYear()}`}
            documentDate={new Date().toISOString().slice(0, 10)}
            language={isEn ? 'en' : 'ar'}
            useLetterhead={useLetterhead}
            onToggleLetterhead={setUseLetterhead}
            signatureRight={{ role: isEn ? 'Accountant' : 'المحاسب المالي' }}
            signatureLeft={{ role: isEn ? 'Managing Director' : 'المدير العام' }}
          >
            {renderReportTable(activeReport, reportData, repCurrency, isEn)}
          </DocumentA4Preview>
        </div>
      )}

      {/* =================================================================
          TAB 4: ACCOUNTING SETTINGS (Categories, Types, Cost Centers, Receipt Asset)
      ================================================================= */}
      {!loading && tab === 'settings' && canSettings && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
          <div className="rounded-2xl border border-white/10 bg-[#161920] p-5 space-y-3">
            <h3 className="font-bold text-sm text-[#B89A62] flex items-center gap-2">
              <Building2 className="h-4 w-4" />
              <span>{isEn ? 'Primary Expense Categories' : 'التصنيفات الرئيسية للمصروفات'}</span>
            </h3>
            <div className="space-y-1.5">
              {categories.map((c) => (
                <div key={c.id} className="rounded-lg border border-white/10 bg-[#111318] px-3 py-2 flex items-center justify-between">
                  <span className="font-semibold text-white">{c.name_ar} {c.name_en ? `(${c.name_en})` : ''}</span>
                  <span className="font-mono text-[10px] text-[#B89A62]">{c.accounting_bucket}</span>
                </div>
              ))}
            </div>
            <form onSubmit={handleAddCategory} className="grid grid-cols-2 gap-2 pt-2 border-t border-white/10">
              <input required placeholder={isEn ? 'Arabic Name *' : 'الاسم بالعربية *'} value={newCat.name_ar} onChange={(e) => setNewCat({ ...newCat, name_ar: e.target.value })} className="rounded border border-white/15 bg-[#111318] px-2.5 py-1.5 text-white" />
              <input placeholder={isEn ? 'English Name' : 'الاسم بالإنجليزية'} value={newCat.name_en} onChange={(e) => setNewCat({ ...newCat, name_en: e.target.value })} className="rounded border border-white/15 bg-[#111318] px-2.5 py-1.5 text-white" />
              <select value={newCat.accounting_bucket} onChange={(e) => setNewCat({ ...newCat, accounting_bucket: e.target.value })} className="rounded border border-white/15 bg-[#111318] px-2.5 py-1.5 text-white">
                <option value="firm_operating">{isEn ? 'Firm Operating' : 'تشغيلي للشركة'}</option>
                <option value="client_billable">{isEn ? 'Client / Case Billable' : 'خاص بعميل / قضية'}</option>
              </select>
              <button type="submit" className="rounded bg-[#B89A62] font-bold text-[#111318] cursor-pointer">{isEn ? 'Add Category' : 'إضافة تصنيف'}</button>
            </form>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#161920] p-5 space-y-3">
            <h3 className="font-bold text-sm text-[#B89A62] flex items-center gap-2">
              <FolderCog className="h-4 w-4" />
              <span>{isEn ? 'Cost Centers' : 'مراكز التكلفة'}</span>
            </h3>
            <div className="space-y-1.5">
              {costCenters.map((cc) => (
                <div key={cc.id} className="rounded-lg border border-white/10 bg-[#111318] px-3 py-2 flex items-center justify-between">
                  <span className="font-semibold text-white">{cc.name_ar}</span>
                  <span dir="ltr" className="font-mono text-[10px] text-[#B89A62]">{cc.code}</span>
                </div>
              ))}
            </div>
            <form onSubmit={handleAddCenter} className="grid grid-cols-2 gap-2 pt-2 border-t border-white/10">
              <input placeholder={isEn ? 'Code (CC_BRANCH)' : 'الرمز (CC_BRANCH)'} value={newCenter.code} onChange={(e) => setNewCenter({ ...newCenter, code: e.target.value })} className="rounded border border-white/15 bg-[#111318] px-2.5 py-1.5 text-white font-mono" />
              <input required placeholder={isEn ? 'Name (Arabic) *' : 'اسم المركز *'} value={newCenter.name_ar} onChange={(e) => setNewCenter({ ...newCenter, name_ar: e.target.value })} className="rounded border border-white/15 bg-[#111318] px-2.5 py-1.5 text-white" />
              <button type="submit" className="col-span-2 rounded bg-[#B89A62] py-1.5 font-bold text-[#111318] cursor-pointer">{isEn ? 'Add Cost Center' : 'إضافة مركز تكلفة'}</button>
            </form>
          </div>

          <div className="lg:col-span-2 rounded-2xl border border-white/10 bg-[#161920] p-5 space-y-3">
            <h3 className="font-bold text-sm text-[#B89A62]">{isEn ? 'Sub-Expense Types (Editable)' : 'أنواع المصروفات الفرعية القابلة للتعديل'}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 max-h-56 overflow-y-auto pe-1">
              {expenseTypes.map((et) => (
                <div key={et.id} className="rounded-lg border border-white/10 bg-[#111318] px-3 py-2">
                  <p className="font-semibold text-white">{et.name_ar}</p>
                  <p className="text-[10px] text-[#E8E6E1]/60">{et.category_name_ar} · {et.default_nature === 'fixed' ? (isEn ? 'Fixed' : 'ثابت') : isEn ? 'Variable' : 'متغير'}</p>
                </div>
              ))}
            </div>
            <form onSubmit={handleAddType} className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-2 border-t border-white/10">
              <select required value={newType.category_id} onChange={(e) => setNewType({ ...newType, category_id: e.target.value })} className="rounded border border-white/15 bg-[#111318] px-2.5 py-1.5 text-white">
                <option value="">{isEn ? '— Select Category —' : '— اختر التصنيف —'}</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name_ar}</option>)}
              </select>
              <input required placeholder={isEn ? 'Expense Type (AR) *' : 'اسم نوع المصروف *'} value={newType.name_ar} onChange={(e) => setNewType({ ...newType, name_ar: e.target.value })} className="rounded border border-white/15 bg-[#111318] px-2.5 py-1.5 text-white" />
              <select value={newType.default_nature} onChange={(e) => setNewType({ ...newType, default_nature: e.target.value })} className="rounded border border-white/15 bg-[#111318] px-2.5 py-1.5 text-white">
                <option value="variable">{isEn ? 'Variable' : 'متغير'}</option>
                <option value="fixed">{isEn ? 'Fixed' : 'ثابت'}</option>
              </select>
              <button type="submit" className="rounded bg-[#B89A62] font-bold text-[#111318] cursor-pointer">{isEn ? 'Add Type' : 'إضافة نوع'}</button>
            </form>
          </div>

          <div className="lg:col-span-2 rounded-2xl border border-[#B89A62]/30 bg-[#161920] p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <img src={OFFICIAL_RECEIPT_VOUCHER_PATH} alt="Receipt Voucher Preview" className="h-16 w-auto rounded border border-[#B89A62]/40 bg-white" />
              <div>
                <p className="font-bold text-white">{isEn ? 'Official Receipt Voucher Artwork (A5 Landscape)' : 'القالب الرسمي المعتمد لوصل القبض (A5 أفقي)'}</p>
                <p className="text-[11px] text-[#E8E6E1]/70">
                  {voucherAsset?.filePresent ? (isEn ? 'Verified local asset loaded (2480 × 1748 px).' : 'تم التحقق من الملف الرسمي المرفق بدقة 300 DPI.') : 'Asset missing'}
                </p>
              </div>
            </div>
            {canApprove && (
              <button type="button" onClick={() => void handleSyncVoucherArtwork()} className="rounded-lg border border-[#B89A62]/50 px-3.5 py-2 font-bold text-[#B89A62] hover:bg-[#B89A62]/15 cursor-pointer">
                {isEn ? 'Sync to Supabase Storage' : 'مزامنة مع Supabase Storage'}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

function renderReportTable(activeReport: ReportKey, data: any, currency: CurrencyCode, isEn: boolean) {
  const th = 'border border-[#B89A62]/50 bg-[#0F223D] text-white px-2.5 py-1.5 font-bold text-start';
  const td = 'border border-[#D8D3C8] px-2.5 py-1.5 text-[#111318]';

  if (activeReport === 'daily' || activeReport === 'monthly' || activeReport === 'yearly') {
    const rows =
      activeReport === 'daily'
        ? data.daily || []
        : activeReport === 'monthly'
        ? data.summary?.byMonth || []
        : data.yearly || [];
    const labelKey = activeReport === 'daily' ? 'date' : activeReport === 'monthly' ? 'month' : 'year';
    return (
      <table className="w-full border-collapse text-[11px]">
        <thead>
          <tr>
            <th className={th}>{activeReport === 'daily' ? (isEn ? 'Date' : 'التاريخ') : activeReport === 'monthly' ? (isEn ? 'Month' : 'الشهر') : isEn ? 'Year' : 'السنة'}</th>
            <th className={th}>{isEn ? 'Firm Operating' : 'مصروفات الشركة التشغيلية'}</th>
            <th className={th}>{isEn ? 'Client / Case (Separate)' : 'العملاء والقضايا (منفصلة)'}</th>
            <th className={th}>{isEn ? 'Combined Total' : 'الإجمالي الكلي'}</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr><td colSpan={4} className={`${td} text-center`}>{isEn ? 'No paid entries yet.' : 'لا توجد مصروفات مدفوعة مسجلة بعد.'}</td></tr>
          ) : rows.map((r: any) => (
            <tr key={r[labelKey]}>
              <td dir="ltr" className={`${td} font-mono font-semibold`}>{r[labelKey]}</td>
              <td dir="ltr" className={`${td} font-mono`}>{formatMoney(r.firmOperating, currency)}</td>
              <td dir="ltr" className={`${td} font-mono`}>{formatMoney(r.clientBillable, currency)}</td>
              <td dir="ltr" className={`${td} font-mono font-bold text-[#0F223D]`}>{formatMoney(r.total, currency)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  if (activeReport === 'fixed_vs_variable') {
    const s = data.summary;
    const total = Math.max(1, s.totalPaidAll);
    return (
      <table className="w-full border-collapse text-[11.5px]">
        <thead>
          <tr>
            <th className={th}>{isEn ? 'Expense Nature' : 'طبيعة المصروف'}</th>
            <th className={th}>{isEn ? 'Total Paid' : 'إجمالي المدفوع'}</th>
            <th className={th}>{isEn ? 'Share %' : 'النسبة'}</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className={`${td} font-bold`}>{isEn ? 'Fixed Expenses' : 'المصروفات الثابتة'}</td>
            <td dir="ltr" className={`${td} font-mono`}>{formatMoney(s.totalFixedPaid, currency)}</td>
            <td dir="ltr" className={`${td} font-mono`}>{((s.totalFixedPaid / total) * 100).toFixed(1)}%</td>
          </tr>
          <tr>
            <td className={`${td} font-bold`}>{isEn ? 'Variable Expenses' : 'المصروفات المتغيرة'}</td>
            <td dir="ltr" className={`${td} font-mono`}>{formatMoney(s.totalVariablePaid, currency)}</td>
            <td dir="ltr" className={`${td} font-mono`}>{((s.totalVariablePaid / total) * 100).toFixed(1)}%</td>
          </tr>
        </tbody>
      </table>
    );
  }

  if (activeReport === 'by_beneficiary' || activeReport === 'by_cost_center') {
    const rows = activeReport === 'by_beneficiary' ? data.summary?.byBeneficiary || [] : data.summary?.byCostCenter || [];
    return (
      <table className="w-full border-collapse text-[11px]">
        <thead>
          <tr>
            <th className={th}>{activeReport === 'by_beneficiary' ? (isEn ? 'Beneficiary' : 'المستفيد') : isEn ? 'Cost Center' : 'مركز التكلفة'}</th>
            <th className={th}>{isEn ? 'Voucher Count' : 'عدد السندات'}</th>
            <th className={th}>{isEn ? 'Total Paid' : 'إجمالي المدفوع'}</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr><td colSpan={3} className={`${td} text-center`}>{isEn ? 'No data yet.' : 'لا توجد بيانات بعد.'}</td></tr>
          ) : rows.map((r: any) => (
            <tr key={r.name}>
              <td className={td}>{r.name}</td>
              <td dir="ltr" className={`${td} font-mono`}>{r.count}</td>
              <td dir="ltr" className={`${td} font-mono font-bold`}>{formatMoney(r.total, currency)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  if (activeReport === 'recurring_alerts') {
    const rows = data.recurring || [];
    return (
      <table className="w-full border-collapse text-[11px]">
        <thead>
          <tr>
            <th className={th}>{isEn ? 'Expense' : 'المصروف الدوري'}</th>
            <th className={th}>{isEn ? 'Beneficiary' : 'المستفيد'}</th>
            <th className={th}>{isEn ? 'Due Date' : 'الاستحقاق'}</th>
            <th className={th}>{isEn ? 'Expected Amount' : 'المبلغ المتوقع'}</th>
            <th className={th}>{isEn ? 'Status' : 'الحالة'}</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr><td colSpan={5} className={`${td} text-center`}>{isEn ? 'No recurring schedules.' : 'لا توجد مصروفات دورية.'}</td></tr>
          ) : rows.map((r: any) => (
            <tr key={r.id}>
              <td className={td}>{r.expense_name}</td>
              <td className={td}>{r.beneficiary_name}</td>
              <td dir="ltr" className={`${td} font-mono`}>{r.next_due_date}</td>
              <td dir="ltr" className={`${td} font-mono`}>{formatMoney(r.expected_amount, r.currency)}</td>
              <td className={td}>{r.dueStatus?.state}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  if (activeReport === 'period_comparison') {
    const pc = data.periodComparison;
    if (!pc) {
      return <p className="text-[11.5px] text-[#292D33]">{isEn ? 'At least two distinct months with paid vouchers are required to compare periods.' : 'يلزم وجود شهرين مختلفين على الأقل من السندات المدفوعة لإظهار المقارنة بين الفترات.'}</p>;
    }
    return (
      <table className="w-full border-collapse text-[11.5px]">
        <thead>
          <tr>
            <th className={th}>{isEn ? 'Metric' : 'البند'}</th>
            <th className={th}>{pc.previous.month}</th>
            <th className={th}>{pc.current.month}</th>
            <th className={th}>{isEn ? 'Change' : 'الفرق'}</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className={`${td} font-bold`}>{isEn ? 'Firm Operating' : 'مصروفات الشركة التشغيلية'}</td>
            <td dir="ltr" className={`${td} font-mono`}>{formatMoney(pc.previous.firmOperating, currency)}</td>
            <td dir="ltr" className={`${td} font-mono`}>{formatMoney(pc.current.firmOperating, currency)}</td>
            <td dir="ltr" className={`${td} font-mono font-bold`}>{formatMoney(pc.deltaFirmOperating, currency)}</td>
          </tr>
          <tr>
            <td className={`${td} font-bold`}>{isEn ? 'Total All Paid' : 'الإجمالي الكلي المدفوع'}</td>
            <td dir="ltr" className={`${td} font-mono`}>{formatMoney(pc.previous.total, currency)}</td>
            <td dir="ltr" className={`${td} font-mono`}>{formatMoney(pc.current.total, currency)}</td>
            <td dir="ltr" className={`${td} font-mono font-bold`}>{formatMoney(pc.deltaTotal, currency)}</td>
          </tr>
        </tbody>
      </table>
    );
  }

  // Category-filtered voucher listings (office / company / client / case)
  const filtered = (data.rows || []).filter((r: any) => r.expense_category_code === activeReport && r.status === 'paid');
  return (
    <table className="w-full border-collapse text-[11px]">
      <thead>
        <tr>
          <th className={th}>{isEn ? 'Voucher No.' : 'رقم السند'}</th>
          <th className={th}>{isEn ? 'Date' : 'التاريخ'}</th>
          <th className={th}>{isEn ? 'Type' : 'النوع'}</th>
          <th className={th}>{isEn ? 'Beneficiary' : 'المستفيد'}</th>
          <th className={th}>{isEn ? 'Amount' : 'المبلغ'}</th>
        </tr>
      </thead>
      <tbody>
        {filtered.length === 0 ? (
          <tr><td colSpan={5} className={`${td} text-center`}>{isEn ? 'No paid vouchers in this category.' : 'لا توجد سندات مدفوعة في هذا التصنيف.'}</td></tr>
        ) : filtered.map((r: any) => (
          <tr key={r.id}>
            <td dir="ltr" className={`${td} font-mono`}>{r.voucher_number}</td>
            <td dir="ltr" className={`${td} font-mono`}>{r.disbursement_date}</td>
            <td className={td}>{r.expense_type}</td>
            <td className={td}>{r.beneficiary_name}</td>
            <td dir="ltr" className={`${td} font-mono font-bold`}>{formatMoney(r.amount, currency)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

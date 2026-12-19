import type { UserRole } from './domain';
import type { CurrencyCode } from './documents';

export const OFFICIAL_RECEIPT_VOUCHER_PATH = '/assets/aistudio/law_hammer_receipt_voucher_31d9b79e.png';

export type ExpenseCategoryCode = 'office' | 'company' | 'client' | 'case';
export type ExpenseNature = 'fixed' | 'variable';
export type RecurrenceInterval = 'monthly' | 'quarterly' | 'yearly' | 'custom_days';

export type DisbursementStatus =
  | 'draft'
  | 'pending_approval'
  | 'reviewed'
  | 'approved'
  | 'paid'
  | 'rejected'
  | 'cancelled'
  | 'reversed';

export type ExtendedPaymentMethod = 'cash' | 'bank_transfer' | 'cheque' | 'electronic' | 'other';

export const EXPENSE_CATEGORY_META: Record<
  ExpenseCategoryCode,
  { ar: string; en: string; bucket: 'firm_operating' | 'client_billable'; requiresClientOrCase: boolean }
> = {
  office: {
    ar: 'مصروفات المكتب',
    en: 'Office Expenses',
    bucket: 'firm_operating',
    requiresClientOrCase: false,
  },
  company: {
    ar: 'مصروفات الشركة',
    en: 'Company Expenses',
    bucket: 'firm_operating',
    requiresClientOrCase: false,
  },
  client: {
    ar: 'مصروفات العملاء',
    en: 'Client Expenses',
    bucket: 'client_billable',
    requiresClientOrCase: true,
  },
  case: {
    ar: 'مصروفات القضايا',
    en: 'Case Expenses',
    bucket: 'client_billable',
    requiresClientOrCase: true,
  },
};

export const EXPENSE_NATURE_LABELS: Record<ExpenseNature, { ar: string; en: string }> = {
  fixed: { ar: 'مصروف ثابت', en: 'Fixed Expense' },
  variable: { ar: 'مصروف متغير', en: 'Variable Expense' },
};

export const DISBURSEMENT_STATUS_LABELS: Record<DisbursementStatus, { ar: string; en: string }> = {
  draft: { ar: 'مسودة', en: 'Draft' },
  pending_approval: { ar: 'بانتظار الاعتماد', en: 'Pending Approval' },
  reviewed: { ar: 'تمت المراجعة', en: 'Reviewed' },
  approved: { ar: 'معتمد', en: 'Approved' },
  paid: { ar: 'مدفوع ومُرحّل', en: 'Paid' },
  rejected: { ar: 'مرفوض', en: 'Rejected' },
  cancelled: { ar: 'ملغي', en: 'Cancelled' },
  reversed: { ar: 'معكوس بسند عكسي', en: 'Reversed' },
};

export const EXTENDED_PAYMENT_METHOD_LABELS: Record<ExtendedPaymentMethod, { ar: string; en: string }> = {
  cash: { ar: 'نقداً', en: 'Cash' },
  bank_transfer: { ar: 'تحويل مصرفي', en: 'Bank Transfer' },
  cheque: { ar: 'صك', en: 'Cheque' },
  electronic: { ar: 'دفع إلكتروني', en: 'Electronic Payment' },
  other: { ar: 'طريقة أخرى', en: 'Other' },
};

export const RECURRENCE_INTERVAL_LABELS: Record<RecurrenceInterval, { ar: string; en: string }> = {
  monthly: { ar: 'شهري', en: 'Monthly' },
  quarterly: { ar: 'ربع سنوي (كل 3 أشهر)', en: 'Quarterly' },
  yearly: { ar: 'سنوي', en: 'Yearly' },
  custom_days: { ar: 'فترة مخصصة (أيام)', en: 'Custom Interval (Days)' },
};

// =========================================================================
// Strict Accounting RBAC Helpers (mirrored in Express middleware & RLS)
// =========================================================================
export function canCreateDisbursementRequest(role: UserRole): boolean {
  return ['SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'ACCOUNTANT', 'LAWYER'].includes(role);
}

export function canCreateNonClientDisbursement(role: UserRole): boolean {
  return ['SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'ACCOUNTANT'].includes(role);
}

export function canReviewDisbursement(role: UserRole): boolean {
  return ['SUPER_ADMIN', 'DIRECTOR', 'ACCOUNTANT'].includes(role);
}

export function canApproveOrRejectDisbursement(role: UserRole): boolean {
  return ['SUPER_ADMIN', 'DIRECTOR'].includes(role);
}

export function canMarkDisbursementPaid(role: UserRole): boolean {
  return ['SUPER_ADMIN', 'DIRECTOR', 'ACCOUNTANT'].includes(role);
}

export function canReverseOrCancelDisbursement(role: UserRole): boolean {
  return ['SUPER_ADMIN', 'DIRECTOR'].includes(role);
}

export function canViewFinancialReports(role: UserRole): boolean {
  return ['SUPER_ADMIN', 'DIRECTOR', 'ACCOUNTANT'].includes(role);
}

export function canManageAccountingSettings(role: UserRole): boolean {
  return ['SUPER_ADMIN', 'DIRECTOR', 'ACCOUNTANT'].includes(role);
}

/**
 * Determine which accounting bucket a disbursement belongs to.
 * Client & Case expenses are ALWAYS kept separate from firm operating expenses!
 */
export function resolveAccountingBucket(categoryCode: string | null | undefined): 'firm_operating' | 'client_billable' {
  const code = String(categoryCode || '').toLowerCase();
  if (code === 'client' || code === 'case') return 'client_billable';
  return 'firm_operating';
}

/**
 * Compute next due date for a recurring expense without mutating the input date string.
 */
export function computeNextDueDate(
  currentDueDate: string,
  interval: RecurrenceInterval,
  customDays = 30
): string {
  const parsed = new Date(`${currentDueDate.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return currentDueDate;

  if (interval === 'monthly') {
    parsed.setUTCMonth(parsed.getUTCMonth() + 1);
  } else if (interval === 'quarterly') {
    parsed.setUTCMonth(parsed.getUTCMonth() + 3);
  } else if (interval === 'yearly') {
    parsed.setUTCFullYear(parsed.getUTCFullYear() + 1);
  } else {
    const safeDays = Math.max(1, Math.min(3650, Math.floor(Number(customDays) || 30)));
    parsed.setUTCDate(parsed.getUTCDate() + safeDays);
  }
  return parsed.toISOString().slice(0, 10);
}

/**
 * Classify whether a recurring expense is overdue, due soon, or upcoming.
 */
export function evaluateRecurringDueStatus(
  nextDueDate: string,
  alertDaysBefore = 7,
  todayIso = new Date().toISOString().slice(0, 10)
): { daysRemaining: number; state: 'overdue' | 'due_soon' | 'upcoming' } {
  const due = new Date(`${nextDueDate.slice(0, 10)}T00:00:00Z`).getTime();
  const today = new Date(`${todayIso.slice(0, 10)}T00:00:00Z`).getTime();
  if (Number.isNaN(due) || Number.isNaN(today)) {
    return { daysRemaining: 999, state: 'upcoming' };
  }
  const daysRemaining = Math.round((due - today) / 86_400_000);
  if (daysRemaining < 0) return { daysRemaining, state: 'overdue' };
  if (daysRemaining <= Math.max(0, alertDaysBefore)) return { daysRemaining, state: 'due_soon' };
  return { daysRemaining, state: 'upcoming' };
}

/**
 * Prevent spreadsheet formula injection (=, +, -, @, \t, \r) before Excel/CSV export.
 */
export function sanitizeSpreadsheetCell(value: unknown): string | number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

export interface VoucherRecordInput {
  id: string;
  voucher_number: string;
  disbursement_date: string;
  expense_category_code?: string;
  expense_category_name?: string;
  expense_type?: string;
  expense_nature?: string;
  cost_center_name?: string;
  beneficiary_name?: string;
  amount: number;
  currency: CurrencyCode;
  status: string;
  client_id?: string | null;
  case_id?: string | null;
}

export interface AccountingSummaryResult {
  currency: CurrencyCode;
  totalPaidAll: number;
  totalFirmOperatingPaid: number;
  totalClientBillablePaid: number;
  totalFixedPaid: number;
  totalVariablePaid: number;
  byCategory: Record<ExpenseCategoryCode, number>;
  pendingApprovalAmount: number;
  pendingApprovalCount: number;
  rejectedCount: number;
  cancelledOrReversedCount: number;
  paidCount: number;
  byMonth: Array<{ month: string; firmOperating: number; clientBillable: number; total: number }>;
  byCostCenter: Array<{ name: string; total: number; count: number }>;
  byBeneficiary: Array<{ name: string; total: number; count: number }>;
}

/**
 * Strictly computes financial dashboard KPIs and reporting aggregates.
 * Mandatory rules:
 * - Rejected, Draft, Pending, Cancelled, Reversed vouchers NEVER count as paid expenses.
 * - Client & Case expenses stay STRICTLY separated from Firm Operating (Office & Company) expenses.
 */
export function computeAccountingSummary(
  vouchers: VoucherRecordInput[],
  currency: CurrencyCode = 'IQD'
): AccountingSummaryResult {
  const byCategory: Record<ExpenseCategoryCode, number> = {
    office: 0,
    company: 0,
    client: 0,
    case: 0,
  };
  let totalFirmOperatingPaid = 0;
  let totalClientBillablePaid = 0;
  let totalFixedPaid = 0;
  let totalVariablePaid = 0;
  let pendingApprovalAmount = 0;
  let pendingApprovalCount = 0;
  let rejectedCount = 0;
  let cancelledOrReversedCount = 0;
  let paidCount = 0;

  const monthMap = new Map<string, { firmOperating: number; clientBillable: number; total: number }>();
  const centerMap = new Map<string, { total: number; count: number }>();
  const beneficiaryMap = new Map<string, { total: number; count: number }>();

  for (const v of vouchers) {
    if (v.currency !== currency) continue;
    const amt = Number(v.amount) || 0;
    const status = String(v.status || '').toLowerCase();

    if (status === 'pending_approval' || status === 'reviewed' || status === 'approved') {
      pendingApprovalAmount += amt;
      pendingApprovalCount += 1;
      continue;
    }
    if (status === 'rejected') {
      rejectedCount += 1;
      continue;
    }
    if (status === 'cancelled' || status === 'reversed') {
      cancelledOrReversedCount += 1;
      continue;
    }
    if (status !== 'paid') continue;

    // Only PAID vouchers are posted and counted!
    paidCount += 1;
    const cat = (['office', 'company', 'client', 'case'].includes(String(v.expense_category_code || ''))
      ? v.expense_category_code
      : v.client_id
      ? 'client'
      : 'office') as ExpenseCategoryCode;

    byCategory[cat] += amt;
    const bucket = resolveAccountingBucket(cat);
    if (bucket === 'client_billable') {
      totalClientBillablePaid += amt;
    } else {
      totalFirmOperatingPaid += amt;
    }

    if (v.expense_nature === 'fixed') totalFixedPaid += amt;
    else totalVariablePaid += amt;

    const month = String(v.disbursement_date || '').slice(0, 7) || 'unknown';
    const prevM = monthMap.get(month) || { firmOperating: 0, clientBillable: 0, total: 0 };
    if (bucket === 'client_billable') prevM.clientBillable += amt;
    else prevM.firmOperating += amt;
    prevM.total += amt;
    monthMap.set(month, prevM);

    const centerKey = String(v.cost_center_name || 'غير محدد').trim() || 'غير محدد';
    const prevC = centerMap.get(centerKey) || { total: 0, count: 0 };
    prevC.total += amt;
    prevC.count += 1;
    centerMap.set(centerKey, prevC);

    const benKey = String(v.beneficiary_name || 'غير محدد').trim() || 'غير محدد';
    const prevB = beneficiaryMap.get(benKey) || { total: 0, count: 0 };
    prevB.total += amt;
    prevB.count += 1;
    beneficiaryMap.set(benKey, prevB);
  }

  return {
    currency,
    totalPaidAll: totalFirmOperatingPaid + totalClientBillablePaid,
    totalFirmOperatingPaid,
    totalClientBillablePaid,
    totalFixedPaid,
    totalVariablePaid,
    byCategory,
    pendingApprovalAmount,
    pendingApprovalCount,
    rejectedCount,
    cancelledOrReversedCount,
    paidCount,
    byMonth: Array.from(monthMap.entries())
      .map(([month, data]) => ({ month, ...data }))
      .sort((a, b) => a.month.localeCompare(b.month)),
    byCostCenter: Array.from(centerMap.entries())
      .map(([name, data]) => ({ name, ...data }))
      .sort((a, b) => b.total - a.total),
    byBeneficiary: Array.from(beneficiaryMap.entries())
      .map(([name, data]) => ({ name, ...data }))
      .sort((a, b) => b.total - a.total),
  };
}

/**
 * Splits ordered numeric block heights into pages strictly respecting page capacity
 * while keeping the signature block attached to the last page (creating a new final
 * page if the signature block would otherwise overflow or overlap the footer).
 */
export function paginateBlocksByHeight(
  blockHeights: number[],
  firstPageCapacity: number,
  nextPageCapacity: number,
  signatureHeight: number
): { pages: number[][]; signatureOnOwnPage: boolean } {
  const safeFirst = Math.max(100, firstPageCapacity);
  const safeNext = Math.max(100, nextPageCapacity);
  const safeSig = Math.max(0, signatureHeight);

  if (blockHeights.length === 0) {
    return { pages: [[]], signatureOnOwnPage: false };
  }

  const pages: number[][] = [];
  let current: number[] = [];
  let used = 0;
  let cap = safeFirst;

  for (let i = 0; i < blockHeights.length; i++) {
    const h = Math.max(1, Number(blockHeights[i]) || 1);
    if (current.length > 0 && used + h > cap) {
      pages.push(current);
      current = [i];
      used = h;
      cap = safeNext;
    } else {
      current.push(i);
      used += h;
    }
  }
  pages.push(current);

  const lastCap = pages.length === 1 ? safeFirst : safeNext;
  let signatureOnOwnPage = false;
  if (safeSig > 0 && used + safeSig > lastCap) {
    // Move last block with signature if possible? Or place signature cleanly on a fresh final page
    pages.push([]);
    signatureOnOwnPage = true;
  }
  return { pages, signatureOnOwnPage };
}

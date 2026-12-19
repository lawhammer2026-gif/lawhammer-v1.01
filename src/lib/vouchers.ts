import type { UserRole } from './domain';
import type { CurrencyCode } from './documents';
import type { ExtendedPaymentMethod } from './accounting';
import {
  computeDisbursementTable,
  parseDecimalToScaledBigInt,
  scaledBigIntToNumber,
  getCurrencyMinorDecimals,
  validateDisbursementTable,
  type DisbursementTableRowInput,
  type DisbursementTableSettings,
  type ComputedDisbursementTable,
} from './disbursementTable';

export type VoucherType = 'receipt' | 'payment';

export type UnifiedVoucherStatus =
  | 'draft'
  | 'pending_approval'
  | 'reviewed'
  | 'approved'
  | 'issued'
  | 'paid'
  | 'rejected'
  | 'cancelled'
  | 'reversed';

export type PartyType = 'company' | 'office' | 'individual' | 'organization';

export const PARTY_TYPE_LABELS: Record<PartyType, { ar: string; en: string }> = {
  company: { ar: 'شركة', en: 'Company' },
  office: { ar: 'مكتب تجاري أو مهني', en: 'Commercial / Professional Office' },
  individual: { ar: 'شخص طبيعي (فرد)', en: 'Individual' },
  organization: { ar: 'جهة أو مؤسسة أخرى', en: 'Organization / Other Entity' },
};

export const UNIFIED_VOUCHER_STATUS_LABELS: Record<UnifiedVoucherStatus, { ar: string; en: string }> = {
  draft: { ar: 'مسودة', en: 'Draft' },
  pending_approval: { ar: 'بانتظار الاعتماد', en: 'Pending Approval' },
  reviewed: { ar: 'تمت المراجعة', en: 'Reviewed' },
  approved: { ar: 'معتمد', en: 'Approved' },
  issued: { ar: 'صادر', en: 'Issued' },
  paid: { ar: 'مدفوع ومُرحّل', en: 'Paid & Posted' },
  rejected: { ar: 'مرفوض', en: 'Rejected' },
  cancelled: { ar: 'ملغى', en: 'Cancelled' },
  reversed: { ar: 'معكوس محاسبياً', en: 'Reversed' },
};

export const VOUCHER_PAYMENT_METHOD_LABELS: Record<ExtendedPaymentMethod, { ar: string; en: string }> = {
  cash: { ar: 'نقداً', en: 'Cash' },
  bank_transfer: { ar: 'تحويل مصرفي', en: 'Bank Transfer' },
  cheque: { ar: 'صك', en: 'Cheque' },
  electronic: { ar: 'دفع إلكتروني', en: 'Electronic Payment' },
  other: { ar: 'أخرى', en: 'Other' },
};

// =========================================================================
// Strict Voucher RBAC Helpers (mirrored on Express backend & Supabase RLS)
// =========================================================================
export function canAccessFinancialVouchers(role: UserRole): boolean {
  return ['SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'ACCOUNTANT', 'LAWYER'].includes(role);
}

export function canCreateVoucher(role: UserRole, type: VoucherType): boolean {
  if (type === 'receipt') {
    return ['SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'ACCOUNTANT', 'LAWYER'].includes(role);
  }
  return ['SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'ACCOUNTANT', 'LAWYER'].includes(role);
}

export function canEditVoucher(role: UserRole, status: string): boolean {
  if (!['draft', 'pending_approval'].includes(status)) return false;
  return ['SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'ACCOUNTANT', 'LAWYER'].includes(role);
}

export function canApproveVoucher(role: UserRole): boolean {
  return ['SUPER_ADMIN', 'DIRECTOR'].includes(role);
}

export function canIssueVoucher(role: UserRole): boolean {
  return ['SUPER_ADMIN', 'DIRECTOR'].includes(role);
}

export function canMarkPaymentVoucherPaid(role: UserRole): boolean {
  return ['SUPER_ADMIN', 'DIRECTOR', 'ACCOUNTANT'].includes(role);
}

export function canCancelOrReverseVoucher(role: UserRole): boolean {
  return ['SUPER_ADMIN', 'DIRECTOR'].includes(role);
}

export function isVoucherLocked(status: string): boolean {
  return ['approved', 'issued', 'paid', 'rejected', 'cancelled', 'reversed'].includes(status);
}

export function isValidVoucherTransition(
  type: VoucherType,
  fromStatus: string,
  targetStatus: UnifiedVoucherStatus
): boolean {
  const from = fromStatus as UnifiedVoucherStatus;
  if (from === 'cancelled' || from === 'reversed') return false;

  const allowed: Record<UnifiedVoucherStatus, UnifiedVoucherStatus[]> = {
    draft: ['pending_approval', 'approved', 'issued', 'cancelled'],
    pending_approval: ['draft', 'approved', 'issued', 'rejected', 'cancelled'],
    reviewed: ['approved', 'issued', 'rejected', 'cancelled'],
    approved: type === 'payment' ? ['issued', 'paid', 'cancelled', 'reversed'] : ['issued', 'cancelled', 'reversed'],
    issued: type === 'payment' ? ['paid', 'cancelled', 'reversed'] : ['cancelled', 'reversed'],
    paid: ['reversed'],
    rejected: ['draft'],
    cancelled: [],
    reversed: [],
  };
  return (allowed[from] || []).includes(targetStatus);
}

// =========================================================================
// Decimal-Safe Voucher Totals Resolver (Single Direct Amount OR Line Items)
// =========================================================================
export interface ResolveVoucherTotalsInput {
  currency: CurrencyCode;
  useLineItems: boolean;
  directAmount: string | number;
  lineItems?: DisbursementTableRowInput[];
  discountAmount?: string | number;
  additionalCharges?: string | number;
}

export interface ResolveVoucherTotalsResult {
  ok: boolean;
  errorAr?: string;
  errorEn?: string;
  amount: number;
  amountMinor: string;
  subtotal: number;
  discountAmount: number;
  additionalCharges: number;
  computedTable: ComputedDisbursementTable | null;
}

export function resolveVoucherTotals(input: ResolveVoucherTotalsInput): ResolveVoucherTotalsResult {
  const currency: CurrencyCode = input.currency === 'USD' ? 'USD' : 'IQD';
  const decimals = getCurrencyMinorDecimals(currency);

  if (input.useLineItems) {
    const items = Array.isArray(input.lineItems) ? input.lineItems : [];
    const settings: Partial<DisbursementTableSettings> = {
      currency,
      discountAmount: input.discountAmount ?? 0,
      additionalCharges: input.additionalCharges ?? 0,
    };
    const issues = validateDisbursementTable(items, settings, { requireNonEmpty: true });
    if (issues.length > 0) {
      return {
        ok: false,
        errorAr: issues[0].messageAr,
        errorEn: issues[0].messageEn,
        amount: 0,
        amountMinor: '0',
        subtotal: 0,
        discountAmount: 0,
        additionalCharges: 0,
        computedTable: null,
      };
    }
    const meaningful = items.filter((r) => {
      const hasName = String(r.itemName ?? '').trim().length > 0;
      const hasDesc = String(r.description ?? '').trim().length > 0;
      const p = parseDecimalToScaledBigInt(r.unitPrice, decimals);
      return hasName || hasDesc || (p.ok && p.value !== 0n);
    });
    const computed = computeDisbursementTable(meaningful, settings);
    if (BigInt(computed.finalTotalMinor) <= 0n) {
      return {
        ok: false,
        errorAr: 'يجب أن يكون الإجمالي النهائي للسند أكبر من صفر.',
        errorEn: 'Final voucher total must be greater than zero.',
        amount: 0,
        amountMinor: '0',
        subtotal: 0,
        discountAmount: 0,
        additionalCharges: 0,
        computedTable: computed,
      };
    }
    return {
      ok: true,
      amount: computed.finalTotal,
      amountMinor: computed.finalTotalMinor,
      subtotal: computed.subtotal,
      discountAmount: computed.discountAmount,
      additionalCharges: computed.additionalCharges,
      computedTable: computed,
    };
  }

  // Single direct amount entry (no line-items table needed)
  const parsed = parseDecimalToScaledBigInt(input.directAmount, decimals);
  if (!parsed.ok || parsed.isNegative || parsed.value <= 0n) {
    return {
      ok: false,
      errorAr: 'يرجى إدخال مبلغ صحيح أكبر من صفر.',
      errorEn: 'Please enter a valid positive amount greater than zero.',
      amount: 0,
      amountMinor: '0',
      subtotal: 0,
      discountAmount: 0,
      additionalCharges: 0,
      computedTable: null,
    };
  }
  const amount = scaledBigIntToNumber(parsed.value, decimals);
  return {
    ok: true,
    amount,
    amountMinor: parsed.value.toString(),
    subtotal: amount,
    discountAmount: 0,
    additionalCharges: 0,
    computedTable: null,
  };
}

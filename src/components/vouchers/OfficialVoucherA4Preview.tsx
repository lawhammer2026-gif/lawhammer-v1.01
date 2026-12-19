import React, { useMemo } from 'react';
import {
  amountToArabicWords,
  amountToEnglishWords,
  formatMoney,
  type CurrencyCode,
} from '../../lib/documents';
import {
  PARTY_TYPE_LABELS,
  UNIFIED_VOUCHER_STATUS_LABELS,
  VOUCHER_PAYMENT_METHOD_LABELS,
  type PartyType,
  type UnifiedVoucherStatus,
  type VoucherType,
} from '../../lib/vouchers';
import {
  DEFAULT_DISBURSEMENT_TABLE_SETTINGS,
  computeDisbursementTable,
  type DisbursementTableRowInput,
  type DisbursementTableSettings,
} from '../../lib/disbursementTable';
import type { ExtendedPaymentMethod } from '../../lib/accounting';
import { DocumentA4Preview } from '../documents/DocumentA4Preview';
import { buildDisbursementTablePrintBlocks } from '../documents/DisbursementTablePrintView';

export interface OfficialVoucherPreviewData {
  voucherType: VoucherType;
  voucherNumber?: string | null;
  voucherDate: string;
  status: UnifiedVoucherStatus;
  language: 'ar' | 'en';
  useLetterhead: boolean;
  currency: CurrencyCode;
  amount: number;
  useLineItems: boolean;
  lineItems?: DisbursementTableRowInput[];
  discountAmount?: number | string;
  additionalCharges?: number | string;
  partyName: string;
  partyType?: PartyType;
  partyPhone?: string;
  paymentMethod: ExtendedPaymentMethod;
  paymentAccount?: string;
  description?: string;
  notes?: string;
  reversalReason?: string | null;
  // Receipt-specific
  fundBucket?: 'firm_fee' | 'client_trust_fund';
  receiptReason?: string;
  previousBalance?: number;
  remainingBalance?: number;
  receivedByName?: string;
  accountantName?: string;
  // Payment-specific
  expenseCategoryName?: string;
  expenseType?: string;
  expenseNature?: 'fixed' | 'variable';
  costCenterName?: string;
  invoiceNumber?: string;
  executedByName?: string;
  approvedByName?: string | null;
  // Optional linkages (hidden automatically if blank)
  clientName?: string;
  contractNumber?: string;
  caseTitle?: string;
  requestReference?: string;
}

interface OfficialVoucherA4PreviewProps {
  data: OfficialVoucherPreviewData;
  onToggleLetterhead?: (next: boolean) => void;
  onPrint?: () => void;
}

interface InfoRowItem {
  label: string;
  value: string;
  ltr?: boolean;
  span2?: boolean;
}

export const OfficialVoucherA4Preview: React.FC<OfficialVoucherA4PreviewProps> = ({
  data,
  onToggleLetterhead,
  onPrint,
}) => {
  const isEn = data.language === 'en';
  const isReceipt = data.voucherType === 'receipt';
  const safeCurrency: CurrencyCode = data.currency === 'USD' ? 'USD' : 'IQD';

  const tableSettings: DisbursementTableSettings = useMemo(
    () => ({
      ...DEFAULT_DISBURSEMENT_TABLE_SETTINGS,
      currency: safeCurrency,
      tableTitle: isReceipt
        ? isEn
          ? 'Receipt Line Items Breakdown'
          : 'تفاصيل بنود القبض'
        : isEn
        ? 'Payment Disbursement Items'
        : 'جدول بنود الصرف',
      discountAmount: data.discountAmount ?? 0,
      additionalCharges: data.additionalCharges ?? 0,
      showAmountInWords: false, // Prominent amount + Tafqeet box already printed at top!
      notes: '',
    }),
    [safeCurrency, isReceipt, isEn, data.discountAmount, data.additionalCharges]
  );

  const computedTable = useMemo(() => {
    if (!data.useLineItems || !data.lineItems || data.lineItems.length === 0) return null;
    return computeDisbursementTable(data.lineItems, tableSettings);
  }, [data.useLineItems, data.lineItems, tableSettings]);

  const effectiveAmount =
    computedTable && computedTable.finalTotal > 0 ? computedTable.finalTotal : Math.max(0, Number(data.amount) || 0);

  const wordsAr = useMemo(
    () => (effectiveAmount > 0 ? amountToArabicWords(effectiveAmount, safeCurrency) : '—'),
    [effectiveAmount, safeCurrency]
  );
  const wordsEn = useMemo(
    () => (effectiveAmount > 0 ? amountToEnglishWords(effectiveAmount, safeCurrency) : '—'),
    [effectiveAmount, safeCurrency]
  );

  const title = isReceipt
    ? 'وصل قبض  |  RECEIPT VOUCHER'
    : 'سند صرف  |  PAYMENT VOUCHER';

  const statusMeta = UNIFIED_VOUCHER_STATUS_LABELS[data.status] || UNIFIED_VOUCHER_STATUS_LABELS.draft;
  const showStamp = isReceipt
    ? data.status === 'approved' || data.status === 'issued'
    : data.status === 'approved' || data.status === 'issued' || data.status === 'paid';

  // Hide empty optional fields cleanly
  const infoRows: InfoRowItem[] = useMemo(() => {
    const rows: InfoRowItem[] = [];
    const push = (label: string, val: string | null | undefined, opts?: { ltr?: boolean; span2?: boolean }) => {
      const clean = String(val || '').trim();
      if (!clean) return;
      rows.push({ label, value: clean, ltr: opts?.ltr, span2: opts?.span2 });
    };

    const partyTypeLabel = data.partyType
      ? isEn
        ? PARTY_TYPE_LABELS[data.partyType]?.en
        : PARTY_TYPE_LABELS[data.partyType]?.ar
      : '';
    const methodLabel =
      VOUCHER_PAYMENT_METHOD_LABELS[data.paymentMethod]?.[isEn ? 'en' : 'ar'] || data.paymentMethod;

    if (isReceipt) {
      push(isEn ? 'Received From' : 'استلمنا من', data.partyName || (isEn ? '—' : '—'), { span2: false });
      push(isEn ? 'Party Type' : 'صفة الدافع', partyTypeLabel);
      push(isEn ? 'Phone' : 'رقم الهاتف', data.partyPhone, { ltr: true });
      push(isEn ? 'Payment Method' : 'طريقة الدفع', methodLabel);
      push(isEn ? 'Account / Channel' : 'الحساب / القناة المالية', data.paymentAccount);
      push(isEn ? 'Receipt Reason' : 'وذلك عن (سبب القبض)', data.receiptReason, { span2: true });
    } else {
      push(isEn ? 'Paid To (Beneficiary)' : 'صُرف إلى (المستفيد)', data.partyName || '—');
      push(isEn ? 'Beneficiary Type' : 'صفة المستفيد', partyTypeLabel);
      push(isEn ? 'Phone' : 'رقم الهاتف', data.partyPhone, { ltr: true });
      push(isEn ? 'Expense Category' : 'تصنيف المصروف', data.expenseCategoryName);
      push(
        isEn ? 'Expense Type / Nature' : 'نوع وطبيعة المصروف',
        [
          data.expenseType,
          data.expenseNature ? (data.expenseNature === 'fixed' ? (isEn ? 'Fixed' : 'ثابت') : isEn ? 'Variable' : 'متغير') : '',
        ]
          .filter(Boolean)
          .join(' · ')
      );
      push(isEn ? 'Cost Center' : 'مركز التكلفة', data.costCenterName);
      push(isEn ? 'Payment Method' : 'طريقة الدفع', methodLabel);
      push(isEn ? 'Account / Channel' : 'الحساب / القناة المالية', data.paymentAccount);
      push(isEn ? 'Invoice / Doc No.' : 'رقم الفاتورة / الإيصال المؤيد', data.invoiceNumber, { ltr: true });
    }

    // Optional linkages — strictly hidden if blank
    push(isEn ? 'Client File' : 'العميل المرتبط', data.clientName);
    push(isEn ? 'Contract Ref.' : 'مرجع العقد', data.contractNumber, { ltr: true });
    push(isEn ? 'Case Ref.' : 'القضية المرتبطة', data.caseTitle);
    push(isEn ? 'Request Ref.' : 'مرجع الطلب', data.requestReference, { ltr: true });

    if (isReceipt && ((data.previousBalance || 0) > 0 || (data.remainingBalance || 0) > 0)) {
      push(isEn ? 'Previous Balance' : 'الرصيد السابق', formatMoney(data.previousBalance || 0, safeCurrency), {
        ltr: true,
      });
      push(isEn ? 'Remaining Balance' : 'الرصيد المتبقي', formatMoney(data.remainingBalance || 0, safeCurrency), {
        ltr: true,
      });
    }

    // Order paired rows first and full-width rows last so zero orphan blank cells ever appear
    const paired = rows.filter((r) => !r.span2);
    const full = rows.filter((r) => r.span2);
    if (paired.length % 2 === 1) {
      paired[paired.length - 1] = { ...paired[paired.length - 1], span2: true };
    }
    return [...paired, ...full];
  }, [data, isEn, isReceipt, safeCurrency]);

  const firstPageHeader = (
    <div className="space-y-2">
      {(data.status === 'cancelled' || data.status === 'reversed') && (
        <div className="rounded border-2 border-red-600/80 bg-red-50 px-3 py-1 text-[10px] font-bold text-red-900">
          {data.status === 'cancelled'
            ? isEn
              ? 'CANCELLED VOUCHER — VOID FOR ACCOUNTING'
              : 'سند ملغى — لا يعتد به للصرف أو التحصيل'
            : isEn
            ? 'REVERSED VOUCHER — ACCOUNTING REVERSAL POSTED'
            : 'سند معكوس محاسبياً — تم ترحيل قيد العكس'}
          {data.reversalReason ? ` (${data.reversalReason})` : ''}
        </div>
      )}

      {isReceipt && data.fundBucket === 'client_trust_fund' && (
        <div className="rounded border border-sky-600/50 bg-sky-50 px-3 py-1 text-[9.5px] font-semibold text-sky-900">
          {isEn
            ? 'CLIENT TRUST / GOVERNMENT DEPOSIT — Segregated from Law Hammer Co. legal fees & operating revenue.'
            : 'أمانات ورسوم حكومية خاصة بالعميل — مبلغ منفصل محاسبياً عن أتعاب الشركة وإيراداتها التشغيلية.'}
        </div>
      )}

      {/* Prominent Amount + Arabic Tafqeet Box */}
      <div className="rounded-lg border-2 border-[#B89A62] bg-[#F7F5F0] px-3.5 py-2 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[9.5px] font-bold text-[#7A5915]">
            {isReceipt
              ? isEn
                ? 'AMOUNT RECEIVED'
                : 'المبلغ المقبوض'
              : isEn
              ? 'AMOUNT DISBURSED'
              : 'المبلغ المصروف'}
          </p>
          <p
            dir="ltr"
            data-testid="voucher-preview-amount"
            className="font-mono text-[18px] font-extrabold text-[#0F223D] tabular-nums leading-tight"
          >
            {formatMoney(effectiveAmount, safeCurrency)}
          </p>
        </div>
        <div className="flex-1 min-w-[200px] border-s border-[#B89A62]/40 ps-3">
          <p className="text-[9px] font-bold text-[#7A5915] mb-0.5">
            {isEn ? 'AMOUNT IN WORDS' : 'المبلغ كتابةً (تفقيط)'}
          </p>
          <p
            data-testid="voucher-preview-words"
            className="text-[10.5px] font-bold text-[#111318] leading-snug"
          >
            {isEn ? wordsEn : wordsAr}
          </p>
        </div>
      </div>

      {/* Structured Symmetrical Key-Value Metadata Grid */}
      <div className="grid grid-cols-2 border border-[#D8D3C8] rounded-md overflow-hidden text-[10px]">
        {infoRows.map((item, idx) => (
          <div
            key={`${item.label}-${idx}`}
            className={`border-b border-e border-[#D8D3C8]/80 px-2.5 py-1 flex items-baseline gap-1.5 bg-white ${
              item.span2 ? 'col-span-2 bg-[#F7F5F0]/55' : ''
            }`}
          >
            <span className="font-bold text-[#0F223D] shrink-0">{item.label}:</span>
            <span
              dir={item.ltr ? 'ltr' : undefined}
              className={`text-[#111318] break-words ${item.ltr ? 'font-mono font-semibold' : ''}`}
            >
              {item.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );

  const paginatedBlocks = useMemo<React.ReactNode[]>(() => {
    const blocks: React.ReactNode[] = [];

    if (data.description && data.description.trim()) {
      blocks.push(
        <div
          key="v-desc"
          className="rounded border border-[#D8D3C8] bg-white px-2.5 py-1.5 text-[10px] text-[#111318] leading-relaxed whitespace-pre-wrap break-words"
        >
          <strong className="text-[#0F223D]">
            {isReceipt
              ? isEn
                ? 'Details / Statement: '
                : 'البيان والتفاصيل: '
              : isEn
              ? 'Disbursement Description: '
              : 'شرح وبيان المصروف: '}
          </strong>
          {data.description.trim()}
        </div>
      );
    }

    if (computedTable) {
      const tableBlocks = buildDisbursementTablePrintBlocks({
        computed: computedTable,
        settings: tableSettings,
        language: data.language,
      });
      blocks.push(...tableBlocks);
    }

    if (data.notes && data.notes.trim()) {
      blocks.push(
        <div
          key="v-notes"
          className="mt-1 rounded border border-[#B89A62]/45 bg-[#F7F5F0]/60 px-2.5 py-1.5 text-[9.5px] text-[#292D33] whitespace-pre-wrap break-words"
        >
          <strong className="text-[#0F223D]">
            {isEn ? 'Additional Notes: ' : 'ملاحظات إضافية: '}
          </strong>
          {data.notes.trim()}
        </div>
      );
    }

    return blocks;
  }, [data.description, data.notes, data.language, computedTable, tableSettings, isReceipt, isEn]);

  return (
    <DocumentA4Preview
      title={title}
      referenceNumber={data.voucherNumber || null}
      documentDate={data.voucherDate}
      language={data.language}
      useLetterhead={data.useLetterhead}
      onToggleLetterhead={onToggleLetterhead}
      orientation="portrait"
      showStamp={showStamp}
      statusLabel={isEn ? statusMeta.en : statusMeta.ar}
      internalVoucherWarning={!isReceipt}
      firstPageHeader={firstPageHeader}
      paginatedBlocks={paginatedBlocks}
      signatureRight={
        isReceipt
          ? { role: isEn ? 'Received By' : 'اسم وتوقيع المستلم', name: data.receivedByName }
          : { role: isEn ? 'Executed By' : 'اسم وتوقيع المنفّذ', name: data.executedByName }
      }
      signatureCenter={
        isReceipt
          ? { role: isEn ? 'Accountant' : 'المحاسب', name: data.accountantName }
          : { role: isEn ? 'Approved By' : 'اعتماد المدير العام', name: data.approvedByName || '' }
      }
      signatureLeft={{
        role: isReceipt
          ? isEn
            ? 'Payer Signature'
            : 'توقيع الدافع'
          : isEn
          ? 'Beneficiary Signature'
          : 'توقيع المستفيد',
        name: '',
      }}
      onPrint={onPrint}
    />
  );
};

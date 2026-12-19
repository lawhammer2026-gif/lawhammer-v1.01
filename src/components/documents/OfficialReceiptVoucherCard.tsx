import React from 'react';
import { Printer, ShieldCheck } from 'lucide-react';
import { OFFICIAL_RECEIPT_VOUCHER_PATH } from '../../lib/accounting';
import { FINANCIAL_STATUS_LABELS, formatMoney, type FinancialStatus } from '../../lib/documents';

interface OfficialReceiptVoucherCardProps {
  receipt: any;
  clientObj?: any;
  language?: 'ar' | 'en';
  onPrint?: () => void;
}

/**
 * Exact A5 Landscape (210 × 148 mm) overlay rendering live receipt fields
 * strictly on top of the unmodified attached `law_hammer_receipt_voucher_31d9b79e.png`
 * artwork (2480 × 1748 px, 300 DPI).
 */
export const OfficialReceiptVoucherCard: React.FC<OfficialReceiptVoucherCardProps> = ({
  receipt,
  clientObj,
  language = 'ar',
  onPrint,
}) => {
  const isEn = language === 'en';
  const method = String(receipt.payment_method || '').toLowerCase();
  const isIssued = receipt.status === 'issued';
  const isReversedOrCancelled = ['reversed', 'cancelled'].includes(String(receipt.status || ''));
  const isUsd = receipt.currency === 'USD';

  const handlePrint = () => {
    if (onPrint) onPrint();
    setTimeout(() => window.print(), 80);
  };

  const statusText = isEn
    ? FINANCIAL_STATUS_LABELS[receipt.status as FinancialStatus]?.en || receipt.status
    : FINANCIAL_STATUS_LABELS[receipt.status as FinancialStatus]?.ar || receipt.status;

  // Exact checkbox coordinates verified visually on 2480 × 1748 PNG:
  // نقداً (Cash): x=73.1%, تحويل مصرفي (Transfer): x=59.9%, صك (Cheque): x=42.4%, y=74.7%
  const activeCheckPos =
    method === 'cash'
      ? { left: '73.1%', top: '74.7%' }
      : method === 'bank_transfer' || method === 'electronic'
      ? { left: '59.9%', top: '74.7%' }
      : method === 'cheque'
      ? { left: '42.4%', top: '74.7%' }
      : null;

  return (
    <div className="space-y-3">
      <div className="lh-no-print flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#181B22] px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-[#F7F5F0]">
            {isEn
              ? 'Official Receipt Voucher Artwork (A5 Landscape · 210 × 148 mm)'
              : 'القالب الرسمي المعتمد لوصل القبض (A5 أفقي · 210 × 148 ملم)'}
          </span>
          <span className="rounded border border-[#B89A62]/40 bg-[#B89A62]/15 px-2 py-0.5 text-[10px] font-bold text-[#B89A62]">
            {statusText}
          </span>
        </div>
        <button
          type="button"
          onClick={handlePrint}
          data-testid="btn-print-receipt-voucher"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#B89A62] px-3.5 py-1.5 text-[11px] font-bold text-[#111318] hover:bg-[#cbb07d] cursor-pointer"
        >
          <Printer className="h-3.5 w-3.5" />
          <span>{isEn ? 'Print Official Voucher' : 'طباعة وصل القبض الرسمي'}</span>
        </button>
      </div>

      <div className="overflow-x-auto pb-2">
        <article
          id="lh-print-sheet"
          dir="rtl"
          className="lh-receipt-voucher-sheet relative mx-auto overflow-hidden bg-white text-[#0F223D] shadow-2xl border border-[#D8D3C8]"
          style={{
            width: '210mm',
            height: '148mm',
            fontFamily: "'IBM Plex Sans Arabic', 'Inter', system-ui, sans-serif",
            WebkitPrintColorAdjust: 'exact',
            printColorAdjust: 'exact',
          }}
        >
          {/* Exact Unmodified Attached Receipt Voucher PNG (2480 × 1748 px) */}
          <img
            src={OFFICIAL_RECEIPT_VOUCHER_PATH}
            alt="Law Hammer Official Receipt Voucher"
            className="pointer-events-none select-none absolute inset-0 h-full w-full object-fill z-0"
            style={{ printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact' }}
          />

          {/* Non-issued status pill safely in top-left blank band below gold line */}
          {!isIssued && (
            <div
              className={`absolute z-20 rounded px-2 py-0.5 text-[8.5px] font-bold border ${
                isReversedOrCancelled
                  ? 'border-red-500 bg-red-50 text-red-800'
                  : 'border-amber-500 bg-amber-50 text-amber-900'
              }`}
              style={{ left: '8.1%', top: '24.8%' }}
            >
              {isReversedOrCancelled
                ? isEn ? 'REVERSED / CANCELLED' : 'سند معكوس / ملغي'
                : isEn ? 'DRAFT — Pending Issuance' : 'مسودة — قبل الإصدار'}
            </div>
          )}

          {/* Receipt Number (over line next to رقم الوصل) */}
          <div
            dir="ltr"
            className="absolute z-10 flex items-end justify-center font-mono text-[9.5px] font-bold text-[#0F223D]"
            style={{ left: '61.0%', top: '35.5%', width: '19.5%', height: '4.5%' }}
          >
            {receipt.receipt_number || (isEn ? 'DRAFT' : 'مسودة')}
          </div>

          {/* Issue Date (over line next to التاريخ / No. / Date) */}
          <div
            dir="ltr"
            className="absolute z-10 flex items-end justify-center font-mono text-[10px] font-bold text-[#0F223D]"
            style={{ left: '17.5%', top: '35.5%', width: '16.0%', height: '4.5%' }}
          >
            {receipt.issue_date}
          </div>

          {/* Received From (استلام المبلغ من) */}
          <div
            className="absolute z-10 flex items-end justify-start px-2 text-[11.5px] font-bold text-[#0F223D] truncate"
            style={{ left: '19.5%', top: '42.4%', width: '53.0%', height: '4.7%' }}
          >
            {receipt.client_name || clientObj?.full_name || '—'}
            {(receipt.client_phone || clientObj?.phone) ? (
              <span dir="ltr" className="ms-2 font-mono text-[9.5px] font-normal text-[#292D33]">
                ({receipt.client_phone || clientObj?.phone})
              </span>
            ) : null}
          </div>

          {/* Amount Numeric Box (مبلغ وقدره رقماً) */}
          <div
            dir="ltr"
            className="absolute z-10 flex items-center justify-center font-mono text-[13.5px] font-extrabold text-[#0F223D]"
            style={{ left: '8.8%', top: '50.6%', width: isUsd ? '32.8%' : '22.0%', height: '6.0%' }}
          >
            {isUsd ? (
              <span className="inline-flex items-center justify-center w-full h-full rounded bg-[#FBF9F4] px-2">
                {formatMoney(receipt.amount, 'USD')}
              </span>
            ) : (
              <span>{Number(receipt.amount || 0).toLocaleString('en-US')}</span>
            )}
          </div>

          {/* Amount in Words (المبلغ كتابةً) */}
          <div
            dir={receipt.language === 'en' ? 'ltr' : 'rtl'}
            className="absolute z-10 flex items-end px-2 text-[10.5px] font-semibold text-[#0F223D] leading-tight truncate"
            style={{ left: '22.5%', top: '58.4%', width: '51.5%', height: '4.5%' }}
          >
            {receipt.language === 'en'
              ? receipt.amount_words_en
              : receipt.amount_words_ar}
          </div>

          {/* Being Payment For (وذلك عن) */}
          <div
            dir={receipt.language === 'en' ? 'ltr' : 'rtl'}
            className="absolute z-10 flex items-end px-2 text-[10.5px] font-medium text-[#111318] truncate"
            style={{ left: '24.5%', top: '65.7%', width: '49.5%', height: '4.5%' }}
          >
            {receipt.receipt_reason}
            {receipt.description ? ` — ${receipt.description}` : ''}
          </div>

          {/* Active Payment Method Checkmark inside Exact Printed Square */}
          {activeCheckPos && (
            <div
              className="absolute z-20 flex items-center justify-center text-[#0F223D] font-extrabold"
              style={{
                left: activeCheckPos.left,
                top: activeCheckPos.top,
                width: '2.3%',
                height: '3.2%',
              }}
              aria-label={`Selected payment method: ${method}`}
            >
              <svg viewBox="0 0 24 24" className="h-full w-full stroke-[#0F223D]" fill="none" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            </div>
          )}

          {/* Signatures Overlay — positioned strictly opposite English captions below the grey signature lines (zero overlap) */}
          <div
            className="absolute z-10 flex items-start justify-start text-[8px] font-semibold text-[#292D33]"
            style={{ left: '73.5%', top: '86.8%', width: '18.5%', height: '2.6%' }}
          >
            {receipt.received_by_name || ''}
          </div>
          <div
            className="absolute z-10 flex items-start justify-start text-[8px] font-semibold text-[#292D33]"
            style={{ left: '50.8%', top: '86.8%', width: '18.5%', height: '2.6%' }}
          >
            {receipt.accountant_name || ''}
          </div>
          <div
            className="absolute z-10 flex items-start justify-start text-[8px] font-semibold text-[#292D33]"
            style={{ left: '29.0%', top: '86.8%', width: '18.5%', height: '2.6%' }}
          >
            {isIssued ? (isEn ? 'Approved' : 'معتمد') : ''}
          </div>

          {/* Official Stamp Overlay inside open left margin beside Company Stamp (zero overlap on label) */}
          {isIssued && (
            <div
              className="absolute z-20 flex items-center justify-center"
              style={{ left: '7.8%', top: '80.6%', width: '9.0%', height: '5.5%' }}
            >
              <div className="inline-flex items-center gap-0.5 rounded-full border-[1.5px] border-[#0F223D]/80 bg-[#B89A62]/15 px-1.5 py-0.5 text-[7px] font-bold text-[#0F223D] whitespace-nowrap">
                <ShieldCheck className="h-2.5 w-2.5 text-[#B89A62]" />
                <span>{isEn ? 'APPROVED' : 'معتمد'}</span>
              </div>
            </div>
          )}
        </article>
      </div>
    </div>
  );
};

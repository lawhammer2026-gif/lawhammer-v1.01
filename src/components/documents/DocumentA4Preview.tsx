import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Printer, FileText, ShieldCheck, AlertTriangle } from 'lucide-react';
import { OFFICIAL_LETTERHEAD_PATH, sanitizeRichHtml } from '../../lib/documents';
import { paginateBlocksByHeight } from '../../lib/accounting';

const ALLOWED_SAFE_TAGS = new Set([
  'p', 'br', 'b', 'strong', 'i', 'em', 'u', 'h1', 'h2', 'h3', 'h4',
  'ul', 'ol', 'li', 'blockquote', 'table', 'thead', 'tbody', 'tr', 'th', 'td',
  'div', 'span', 'hr',
]);

function renderSanitizedNode(node: ChildNode, key: string): React.ReactNode {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return null;
  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();
  if (!ALLOWED_SAFE_TAGS.has(tag)) {
    return Array.from(el.childNodes).map((c, i) => renderSanitizedNode(c, `${key}-${i}`));
  }

  const props: Record<string, any> = { key };
  const dir = el.getAttribute('dir');
  if (dir === 'rtl' || dir === 'ltr') props.dir = dir;
  const styleAlign = el.style?.textAlign;
  if (styleAlign && ['left', 'right', 'center', 'justify'].includes(styleAlign)) {
    props.style = { textAlign: styleAlign };
  }
  const colSpan = el.getAttribute('colspan');
  if (colSpan && (tag === 'td' || tag === 'th')) {
    props.colSpan = Math.min(12, Math.max(1, Number(colSpan) || 1));
  }

  if (tag === 'h3' || tag === 'h2') {
    props.className = 'font-bold text-[#0F223D] mt-3.5 mb-1.5 text-[13px] border-b border-[#B89A62]/30 pb-1 break-after-avoid';
  } else if (tag === 'p') {
    props.className = 'mb-2.5 leading-[1.85] text-[12px] text-[#111318] break-words';
  } else if (tag === 'ul') {
    props.className = 'list-disc ps-5 mb-2.5 space-y-1 text-[12px]';
  } else if (tag === 'ol') {
    props.className = 'list-decimal ps-5 mb-2.5 space-y-1 text-[12px]';
  } else if (tag === 'table') {
    props.className = 'w-full border-collapse my-2.5 text-[11px]';
  } else if (tag === 'thead') {
    props.className = 'table-header-group';
  } else if (tag === 'th') {
    props.className = 'border border-[#B89A62]/50 bg-[#0F223D] text-white px-2.5 py-1.5 font-bold text-start';
  } else if (tag === 'td') {
    props.className = 'border border-[#D8D3C8] px-2.5 py-1.5 text-[#111318] align-top break-words';
  } else if (tag === 'blockquote') {
    props.className = 'border-s-2 border-[#B89A62] ps-3 my-2 text-[#292D33] italic';
  } else if (tag === 'hr') {
    props.className = 'border-0 border-t border-[#B89A62]/40 my-3';
  }

  if (tag === 'br' || tag === 'hr') {
    return React.createElement(tag, props);
  }

  return React.createElement(
    tag,
    props,
    Array.from(el.childNodes).map((c, i) => renderSanitizedNode(c, `${key}-${i}`))
  );
}

/**
 * Pure React AST renderer for sanitized rich HTML.
 * Avoids dangerouslySetInnerHTML completely while preserving headings, lists, bold/italic, tables, and RTL/LTR alignment.
 */
export const SafeRichContent: React.FC<{ html: string; className?: string }> = ({ html, className = '' }) => {
  const nodes = useMemo(() => {
    const clean = sanitizeRichHtml(html || '');
    if (typeof window === 'undefined' || !clean) return [];
    const doc = new DOMParser().parseFromString(`<div>${clean}</div>`, 'text/html');
    const root = doc.body.firstChild;
    if (!root) return [];
    return Array.from(root.childNodes).map((c, i) => renderSanitizedNode(c, `n-${i}`));
  }, [html]);

  return <div className={`lh-rich-content ${className}`}>{nodes}</div>;
};

/**
 * Splits sanitized rich HTML into top-level blocks so long documents & tables paginate cleanly across A4 sheets.
 * Large tables (> 8 body rows) are chunked into repeated-thead slices so headers repeat on every page.
 */
export function splitRichHtmlToBlocks(html: string, maxTableRowsPerSlice = 10): React.ReactNode[] {
  const clean = sanitizeRichHtml(html || '');
  if (typeof window === 'undefined' || !clean) return [];
  const doc = new DOMParser().parseFromString(`<div>${clean}</div>`, 'text/html');
  const root = doc.body.firstChild;
  if (!root) return [];

  const blocks: React.ReactNode[] = [];
  let idx = 0;

  Array.from(root.childNodes).forEach((child) => {
    if (child.nodeType === Node.TEXT_NODE) {
      if (!child.textContent?.trim()) return;
      blocks.push(
        <p key={`txt-${idx++}`} className="mb-2.5 leading-[1.85] text-[12px] text-[#111318] break-words">
          {child.textContent}
        </p>
      );
      return;
    }
    if (child.nodeType !== Node.ELEMENT_NODE) return;
    const el = child as HTMLElement;
    const tag = el.tagName.toLowerCase();

    if (tag === 'table') {
      const thead = el.querySelector('thead');
      const allRows = Array.from(el.querySelectorAll('tbody > tr, :scope > tr')).filter(
        (tr) => !thead || !thead.contains(tr)
      );
      if (allRows.length > maxTableRowsPerSlice) {
        for (let r = 0; r < allRows.length; r += maxTableRowsPerSlice) {
          const sliceRows = allRows.slice(r, r + maxTableRowsPerSlice);
          blocks.push(
            <table key={`tbl-${idx++}`} className="w-full border-collapse my-2.5 text-[11px]">
              {thead && renderSanitizedNode(thead, `th-${idx}-${r}`)}
              <tbody>
                {sliceRows.map((tr, ti) => renderSanitizedNode(tr, `tr-${idx}-${r}-${ti}`))}
              </tbody>
            </table>
          );
        }
        return;
      }
    }

    blocks.push(renderSanitizedNode(child, `blk-${idx++}`));
  });

  return blocks.filter(Boolean);
}

export interface A4SignatureSlot {
  role: string;
  name?: string;
}

export interface A4PreviewProps {
  title?: string;
  referenceNumber?: string | null;
  documentDate?: string;
  language?: 'ar' | 'en';
  useLetterhead: boolean;
  onToggleLetterhead?: (next: boolean) => void;
  orientation?: 'portrait' | 'landscape';
  compactSlip?: boolean;
  showStamp?: boolean;
  statusLabel?: string;
  unresolvedVariables?: string[];
  internalVoucherWarning?: boolean;
  signatureLeft?: A4SignatureSlot;
  signatureCenter?: A4SignatureSlot;
  signatureRight?: A4SignatureSlot;
  onPrint?: () => void;
  /** Optional explicit list of React blocks for exact automatic multi-page pagination */
  paginatedBlocks?: React.ReactNode[];
  /** Optional fixed sub-header block printed only on Page 1 (below ref/date strip) */
  firstPageHeader?: React.ReactNode;
  children?: React.ReactNode;
}

const MM_TO_PX = 96 / 25.4;

export const DocumentA4Preview: React.FC<A4PreviewProps> = ({
  title,
  referenceNumber,
  documentDate,
  language = 'ar',
  useLetterhead,
  onToggleLetterhead,
  orientation = 'portrait',
  compactSlip = false,
  showStamp = false,
  statusLabel,
  unresolvedVariables = [],
  internalVoucherWarning = false,
  signatureLeft,
  signatureCenter,
  signatureRight,
  onPrint,
  paginatedBlocks,
  firstPageHeader,
  children,
}) => {
  const isEn = language === 'en';
  const dir = isEn ? 'ltr' : 'rtl';
  const hasAnySignature = Boolean(signatureLeft || signatureCenter || signatureRight || showStamp);

  // Measure actual rendered heights to split across real A4 pages without clipping/overlapping
  const blockList = useMemo<React.ReactNode[]>(() => {
    if (paginatedBlocks && paginatedBlocks.length > 0) return paginatedBlocks;
    if (!children) return [];
    const arr = React.Children.toArray(children).filter(Boolean);
    return arr;
  }, [paginatedBlocks, children]);

  const measureWrapRef = useRef<HTMLDivElement | null>(null);
  const firstMetaRef = useRef<HTMLDivElement | null>(null);
  const sigMeasureRef = useRef<HTMLDivElement | null>(null);

  const [pagePlan, setPagePlan] = useState<{ pages: number[][]; signatureOnOwnPage: boolean }>({
    pages: [blockList.map((_, i) => i)],
    signatureOnOwnPage: false,
  });

  useLayoutEffect(() => {
    if (compactSlip || blockList.length === 0) {
      setPagePlan({ pages: [blockList.map((_, i) => i)], signatureOnOwnPage: false });
      return;
    }

    const computePages = () => {
      const wrap = measureWrapRef.current;
      if (!wrap) return;
      const itemEls = Array.from(wrap.querySelectorAll('[data-lh-block-idx]')) as HTMLElement[];
      if (itemEls.length === 0) return;

      const heights = itemEls.map((el) => el.getBoundingClientRect().height + 6);
      // Exact printable height inside the safe zone of Law Hammer's 2480x3508 A4 PNG:
      // Portrait 297mm - 58mm top (double gold rule clearance) - 44mm bottom (page strip + footer rule) = 195mm
      const totalSafeMm =
        orientation === 'landscape'
          ? useLetterhead
            ? 210 - 36 - 28
            : 210 - 32
          : useLetterhead
          ? 297 - 58 - 44
          : 297 - 36;
      const totalSafePx = totalSafeMm * MM_TO_PX;
      const firstHeaderH = (firstMetaRef.current?.getBoundingClientRect().height || 0) + 12;
      const sigH = hasAnySignature ? (sigMeasureRef.current?.getBoundingClientRect().height || 92) + 18 : 0;

      // Subtract 14px breathing buffer on every page so content never kisses the footer line
      const firstCap = Math.max(120, totalSafePx - firstHeaderH - 14);
      const nextCap = Math.max(140, totalSafePx - 14);

      const nextPlan = paginateBlocksByHeight(heights, firstCap, nextCap, sigH);
      setPagePlan(nextPlan);
    };

    computePages();
    const timer = window.setTimeout(computePages, 120);
    return () => window.clearTimeout(timer);
  }, [blockList, compactSlip, orientation, useLetterhead, hasAnySignature, title, referenceNumber, documentDate, internalVoucherWarning]);

  const handlePrint = () => {
    if (onPrint) onPrint();
    setTimeout(() => {
      window.print();
    }, 80);
  };

  const totalPages = compactSlip ? 1 : Math.max(1, pagePlan.pages.length);

  // Safe inner margins aligned strictly to Law Hammer's original 2480×3508 PNG:
  // Header ends ≈ 52.5mm → pt-[58mm]; Footer gold rule ≈ 36.5mm from bottom → pb-[44mm]
  const contentPadding =
    useLetterhead && !compactSlip
      ? orientation === 'landscape'
        ? 'pt-[36mm] pb-[28mm] px-[16mm]'
        : 'pt-[58mm] pb-[44mm] px-[16mm]'
      : compactSlip
      ? 'p-6 sm:p-8'
      : 'pt-[18mm] pb-[18mm] px-[16mm]';

  const pageSizeStyle: React.CSSProperties = compactSlip
    ? { width: '100%', maxWidth: '190mm', minHeight: '135mm' }
    : orientation === 'landscape'
    ? { width: '297mm', height: '210mm' }
    : { width: '210mm', height: '297mm' };

  const signatureBlockMarkup = (
    <div
      className={`mt-3 pt-2 border-t border-[#D8D3C8] grid gap-3 items-end text-center text-[10.5px] break-inside-avoid ${
        signatureCenter ? 'grid-cols-4' : 'grid-cols-3'
      }`}
    >
      <div className="space-y-3">
        {signatureRight && (
          <>
            <p className="font-bold text-[#0F223D]">{signatureRight.role}</p>
            <div className="border-b border-dashed border-[#0F223D]/40 pb-0.5 text-[#292D33] min-h-[16px]">
              {signatureRight.name || '........................'}
            </div>
          </>
        )}
      </div>

      {signatureCenter && (
        <div className="space-y-3">
          <p className="font-bold text-[#0F223D]">{signatureCenter.role}</p>
          <div className="border-b border-dashed border-[#0F223D]/40 pb-0.5 text-[#292D33] min-h-[16px]">
            {signatureCenter.name || '........................'}
          </div>
        </div>
      )}

      <div className="flex flex-col items-center justify-center">
        {showStamp ? (
          <div className="inline-flex flex-col items-center justify-center rounded-full border-2 border-[#0F223D]/75 bg-[#B89A62]/12 px-3 py-1.5 text-[8.5px] font-bold text-[#0F223D]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#B89A62] mb-0.5" />
            <span>{isEn ? 'LAW HAMMER CO.' : 'شركة مطرقة القانون'}</span>
            <span className="text-[#8E7038]">{isEn ? 'APPROVED' : 'معتمد'}</span>
          </div>
        ) : (
          <div className="rounded border border-dashed border-[#D8D3C8] px-3 py-1.5 text-[9px] text-[#292D33]/60">
            {isEn ? 'Official Stamp Space' : 'مكان الختم الرسمي'}
          </div>
        )}
      </div>

      <div className="space-y-3">
        {signatureLeft && (
          <>
            <p className="font-bold text-[#0F223D]">{signatureLeft.role}</p>
            <div className="border-b border-dashed border-[#0F223D]/40 pb-0.5 text-[#292D33] min-h-[16px]">
              {signatureLeft.name || '........................'}
            </div>
          </>
        )}
      </div>
    </div>
  );

  const metaStripMarkup = (
    <div className="space-y-2.5">
      {internalVoucherWarning && (
        <div className="rounded border border-amber-500/60 bg-amber-50/95 px-3 py-1.5 text-[10px] font-semibold text-amber-900 leading-relaxed">
          {isEn
            ? 'INTERNAL COMPANY DISBURSEMENT VOUCHER — This document records Law Hammer Co. disbursements and is NOT an official government receipt. Original government receipts must be attached separately.'
            : 'سند صرف داخلي صادر عن شركة مطرقة القانون لإثبات تسجيل المصروف فقط — لا يُعدّ وصلاً حكومياً رسمياً، ويُرفق معه الإيصال الحكومي الأصلي.'}
        </div>
      )}

      {/* Opposite-side Ref Number & Date row strictly below the double gold header rule */}
      {(referenceNumber || documentDate || title) && (
        <div className="space-y-2 border-b border-[#B89A62]/45 pb-2.5">
          <div className="flex flex-wrap items-center justify-between gap-4 text-[11px] text-[#292D33]">
            <div>
              {referenceNumber ? (
                <p>
                  <strong className="text-[#0F223D]">{isEn ? 'Ref No.:' : 'الرقم المرجعي:'}</strong>{' '}
                  <span dir="ltr" className="font-mono font-bold text-[#0F223D]">
                    {referenceNumber}
                  </span>
                </p>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded border border-amber-500/60 bg-amber-50 px-2.5 py-0.5 text-[10px] font-bold text-amber-900">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-600" />
                  {isEn ? 'Status: DRAFT (Not Yet Issued)' : 'حالة المستند: مسودة (قبل الإصدار)'}
                </span>
              )}
            </div>
            {documentDate && (
              <p>
                <strong className="text-[#0F223D]">{isEn ? 'Date:' : 'التاريخ:'}</strong>{' '}
                <span dir="ltr" className="font-mono font-semibold text-[#111318]">
                  {documentDate}
                </span>
              </p>
            )}
          </div>
          {title && (
            <h1 className="text-[15.5px] font-bold text-[#0F223D] leading-snug text-center pt-0.5">
              {title}
            </h1>
          )}
        </div>
      )}

      {firstPageHeader && <div>{firstPageHeader}</div>}
    </div>
  );

  return (
    <div className="space-y-3">
      {/* Screen-only Preview Controls Toolbar */}
      <div className="lh-no-print flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#181B22] px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <FileText className="h-4 w-4 text-[#B89A62]" />
          <span className="font-semibold text-[#F7F5F0]">
            {compactSlip
              ? isEn
                ? 'Compact Receipt Preview'
                : 'معاينة إيصال مختصر'
              : orientation === 'landscape'
              ? isEn
                ? `A4 Landscape Preview (${totalPages} ${totalPages === 1 ? 'page' : 'pages'})`
                : `معاينة A4 أفقي (${totalPages} ${totalPages === 1 ? 'صفحة' : 'صفحات'})`
              : isEn
              ? `A4 Portrait Preview (210 × 297 mm · ${totalPages} ${totalPages === 1 ? 'page' : 'pages'})`
              : `معاينة A4 عمودي (210 × 297 ملم · ${totalPages} ${totalPages === 1 ? 'صفحة' : 'صفحات'})`}
          </span>
          {statusLabel && (
            <span className="rounded-md border border-[#B89A62]/40 bg-[#B89A62]/15 px-2 py-0.5 text-[11px] font-semibold text-[#B89A62]">
              {statusLabel}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onToggleLetterhead && (
            <button
              type="button"
              onClick={() => onToggleLetterhead(!useLetterhead)}
              className="rounded-lg border border-white/15 bg-[#111318] px-3 py-1.5 text-[11px] font-semibold text-[#E8E6E1] hover:border-[#B89A62] cursor-pointer"
            >
              {useLetterhead
                ? isEn
                  ? 'Switch to White Paper'
                  : 'الطباعة على ورق أبيض دون كليشة'
                : isEn
                ? 'Use Official Letterhead'
                : 'إظهار الكليشة الرسمية'}
            </button>
          )}
          <button
            type="button"
            onClick={handlePrint}
            data-testid="btn-print-a4"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#B89A62] px-3.5 py-1.5 text-[11px] font-bold text-[#111318] hover:bg-[#cbb07d] cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>{isEn ? 'Print / Save PDF' : 'طباعة / حفظ PDF'}</span>
          </button>
        </div>
      </div>

      {unresolvedVariables.length > 0 && (
        <div className="lh-no-print flex items-start gap-2 rounded-xl border border-amber-400/40 bg-amber-950/50 px-4 py-2.5 text-xs text-amber-200">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>
            {isEn
              ? `Warning: Unresolved template variables detected (${unresolvedVariables.join(', ')}). Fill all fields before approving.`
              : `تنبيه: توجد حقول ديناميكية غير مملوءة (${unresolvedVariables.join(' ، ')}). لا يُسمح باعتماد النسخة النهائية قبل إكمالها.`}
          </span>
        </div>
      )}

      {/* Off-screen height measurement probe matching exact A4 inner column width */}
      {!compactSlip && (
        <div
          aria-hidden="true"
          className="lh-no-print pointer-events-none fixed -left-[99999px] top-0 opacity-0 bg-white"
          dir={dir}
          style={{
            width: orientation === 'landscape' ? '265mm' : '178mm',
            fontFamily: isEn
              ? "'Inter', system-ui, sans-serif"
              : "'IBM Plex Sans Arabic', 'Inter', system-ui, sans-serif",
          }}
        >
          <div ref={firstMetaRef}>{metaStripMarkup}</div>
          <div ref={measureWrapRef}>
            {blockList.map((blk, i) => (
              <div key={`m-${i}`} data-lh-block-idx={i} className="flow-root">
                {blk}
              </div>
            ))}
          </div>
          {hasAnySignature && <div ref={sigMeasureRef}>{signatureBlockMarkup}</div>}
        </div>
      )}

      {/* Multi-Page Printable A4 Sheets */}
      <div className="overflow-x-auto pb-2">
        <div
          id="lh-print-sheet"
          dir={dir}
          className={`lh-print-sheet mx-auto space-y-6 ${
            orientation === 'landscape' ? 'lh-page-landscape' : 'lh-page-portrait'
          }`}
          style={{
            fontFamily: isEn
              ? "'Inter', system-ui, sans-serif"
              : "'IBM Plex Sans Arabic', 'Inter', system-ui, sans-serif",
            WebkitPrintColorAdjust: 'exact',
            printColorAdjust: 'exact',
          }}
        >
          {pagePlan.pages.map((blockIndices, pIdx) => {
            const pageNum = pIdx + 1;
            const isFirst = pIdx === 0;
            const isLast = pIdx === pagePlan.pages.length - 1;

            return (
              <article
                key={`page-${pIdx}`}
                data-lh-page-number={pageNum}
                className="lh-a4-page relative mx-auto overflow-hidden bg-white text-[#111318] shadow-2xl border border-[#D8D3C8]"
                style={pageSizeStyle}
              >
                {/* Exact Unmodified Official Letterhead Artwork (2480 × 3508 px = exact 210 × 297 mm) */}
                {useLetterhead && !compactSlip && (
                  <img
                    src={OFFICIAL_LETTERHEAD_PATH}
                    alt="Law Hammer Co. Official A4 Letterhead"
                    className="pointer-events-none select-none absolute inset-0 h-full w-full object-fill z-0"
                    style={{ printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact' }}
                  />
                )}

                {/* Compact Receipt Mini Header */}
                {compactSlip && (
                  <div className="border-b-2 border-[#B89A62] px-6 pt-5 pb-3 flex items-center justify-between gap-4">
                    <div>
                      <p className="font-bold text-sm text-[#0F223D]">شركة مطرقة القانون</p>
                      <p className="text-[11px] text-[#292D33]">للمحاماة والاستشارات القانونية</p>
                    </div>
                    <img
                      src="/assets/law_hammer_emblem_transparent.png"
                      alt="Law Hammer Emblem"
                      className="h-11 w-11 object-contain"
                    />
                    <div dir="ltr" className="text-left">
                      <p className="font-bold text-sm text-[#0F223D]">Law Hammer Co.</p>
                      <p className="text-[10px] text-[#292D33]">lawhammer.legal</p>
                    </div>
                  </div>
                )}

                {/* Safe Content Zone strictly between double header rule & footer line */}
                <div className={`relative z-10 flex h-full flex-col justify-between ${contentPadding}`}>
                  <div className="space-y-3">
                    {isFirst ? (
                      metaStripMarkup
                    ) : (
                      /* Continuation header strip for Page 2+ (strictly below double gold rule) */
                      <div className="flex items-center justify-between border-b border-[#B89A62]/35 pb-1.5 text-[10px] text-[#292D33]/80">
                        <span className="font-semibold text-[#0F223D] truncate max-w-[65%]">
                          {title || (isEn ? 'Official Document (Continued)' : 'تابع المستند الرسمي')}
                        </span>
                        <span dir="ltr" className="font-mono">
                          {referenceNumber || (isEn ? 'DRAFT' : 'مسودة')}
                          {documentDate ? ` · ${documentDate}` : ''}
                        </span>
                      </div>
                    )}

                    {/* Blocks Assigned to This Page */}
                    <div className="text-[#111318] space-y-1.5">
                      {compactSlip
                        ? children
                        : blockIndices.map((bi) => (
                            <div key={`p-${pIdx}-b-${bi}`} className="flow-root">
                              {blockList[bi]}
                            </div>
                          ))}
                    </div>
                  </div>

                  {/* Signatures & Official Stamp attached strictly to the final page */}
                  {isLast && hasAnySignature && signatureBlockMarkup}
                </div>

                {/* Independent Page Number Slot (strictly above bottom gold footer rule — zero overlap) */}
                {!compactSlip && (
                  <div
                    className={`pointer-events-none absolute inset-x-[16mm] z-20 flex items-center justify-between text-[9px] font-semibold text-[#292D33]/75 ${
                      useLetterhead
                        ? orientation === 'landscape'
                          ? 'bottom-[22mm]'
                          : 'bottom-[38mm]'
                        : 'bottom-[8mm]'
                    }`}
                  >
                    <span className="truncate max-w-[55%]">
                      {referenceNumber ? (
                        <span dir="ltr" className="font-mono">{referenceNumber}</span>
                      ) : (
                        <span>{isEn ? 'Draft — Pending Approval' : 'مسودة — قبل الإصدار'}</span>
                      )}
                    </span>
                    <span dir="ltr" className="font-mono">
                      {isEn ? `Page ${pageNum} of ${totalPages}` : `صفحة ${pageNum} من ${totalPages}`}
                    </span>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
};

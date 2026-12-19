import React from 'react';
import {
  formatExactQuantity,
  formatMinorMoney,
  type ComputedDisbursementRow,
  type ComputedDisbursementTable,
  type DisbursementTableSettings,
} from '../../lib/disbursementTable';

interface PrintBlocksOptions {
  computed: ComputedDisbursementTable;
  settings: DisbursementTableSettings;
  language: 'ar' | 'en';
  rowsPerSlice?: number;
}

/**
 * Pure React JSX builder producing paginated A4 table slices.
 * ZERO HTML string concatenation, ZERO dangerouslySetInnerHTML.
 * Repeats <thead> cleanly on every page slice and keeps summary + Tafqeet + notes on the final slice.
 */
export function buildDisbursementTablePrintBlocks({
  computed,
  settings,
  language,
  rowsPerSlice = 6,
}: PrintBlocksOptions): React.ReactNode[] {
  const isEn = language === 'en';
  const rows = computed.rows.filter(
    (r) =>
      r.itemName.trim().length > 0 ||
      r.description.trim().length > 0 ||
      r.unitPrice > 0
  );

  // Determine active columns so colSpan aligns perfectly on every summary row
  const showDetails = settings.showDetails;
  const showQuantity = settings.showQuantity;
  const showUnitPrice = settings.showUnitPrice;
  const showLineTotal = settings.showLineTotal;

  const colCount =
    2 + // Row # + Item Name
    (showDetails ? 1 : 0) +
    (showQuantity ? 1 : 0) +
    (showUnitPrice ? 1 : 0) +
    (showLineTotal ? 1 : 0);

  const labelColSpan = showLineTotal ? Math.max(1, colCount - 1) : colCount;

  // Shared column widths ensuring exact vertical alignment between data rows & totals footer
  const renderColGroup = (keyPrefix: string) => (
    <colgroup key={`${keyPrefix}-cols`}>
      <col style={{ width: '6%' }} />
      <col style={{ width: showDetails ? '20%' : '44%' }} />
      {showDetails && <col />}
      {showQuantity && <col style={{ width: '9%' }} />}
      {showUnitPrice && <col style={{ width: '16%' }} />}
      {showLineTotal && <col style={{ width: '16%' }} />}
    </colgroup>
  );

  const renderHeader = (keyPrefix: string) => (
    <thead className="table-header-group" key={`${keyPrefix}-thead`}>
      <tr className="bg-[#0F223D] text-white text-[10.5px]">
        <th className="border border-[#0F223D] px-1.5 py-2 text-center font-bold">
          {isEn ? '#' : 'ت'}
        </th>
        <th className="border border-[#0F223D] px-2.5 py-2 text-start font-bold">
          {isEn ? 'Item' : 'البند'}
        </th>
        {showDetails && (
          <th className="border border-[#0F223D] px-2.5 py-2 text-start font-bold">
            {isEn ? 'Details' : 'التفاصيل'}
          </th>
        )}
        {showQuantity && (
          <th className="border border-[#0F223D] px-1.5 py-2 text-center font-bold">
            {isEn ? 'Qty' : 'الكمية'}
          </th>
        )}
        {showUnitPrice && (
          <th className="border border-[#0F223D] px-2 py-2 text-end font-bold">
            {isEn ? 'Unit Price' : 'سعر الوحدة'}
          </th>
        )}
        {showLineTotal && (
          <th className="border border-[#0F223D] px-2 py-2 text-end font-bold">
            {isEn ? 'Total' : 'الإجمالي'}
          </th>
        )}
      </tr>
    </thead>
  );

  const renderRow = (row: ComputedDisbursementRow, idx: number) => (
    <tr
      key={row.id}
      className={`break-inside-avoid text-[10.5px] leading-relaxed ${
        idx % 2 === 1 ? 'bg-[#F7F5F0]/75' : 'bg-white'
      }`}
    >
      <td className="border border-[#D8D3C8] px-1.5 py-1.5 text-center font-mono font-semibold text-[#0F223D] align-top">
        {row.rowNumber}
      </td>
      <td className="border border-[#D8D3C8] px-2.5 py-1.5 text-[#111318] font-semibold break-words align-top">
        {row.itemName || '—'}
      </td>
      {showDetails && (
        <td className="border border-[#D8D3C8] px-2.5 py-1.5 text-[#292D33] whitespace-pre-wrap break-words align-top">
          {row.description || '—'}
        </td>
      )}
      {showQuantity && (
        <td
          dir="ltr"
          className="border border-[#D8D3C8] px-2 py-1.5 text-center font-mono tabular-nums text-[#111318] align-top"
        >
          {formatExactQuantity(row.quantity, row.useQuantity)}
        </td>
      )}
      {showUnitPrice && (
        <td
          dir="ltr"
          className="border border-[#D8D3C8] px-2 py-1.5 text-end font-mono tabular-nums text-[#111318] whitespace-nowrap align-top"
        >
          {formatMinorMoney(row.unitPriceMinor, computed.currency, language)}
        </td>
      )}
      {showLineTotal && (
        <td
          dir="ltr"
          className="border border-[#D8D3C8] px-2 py-1.5 text-end font-mono tabular-nums font-bold text-[#0F223D] whitespace-nowrap align-top"
        >
          {formatMinorMoney(row.lineTotalMinor, computed.currency, language)}
        </td>
      )}
    </tr>
  );

  const blocks: React.ReactNode[] = [];

  if (settings.tableTitle.trim()) {
    blocks.push(
      <h2
        key="disb-tbl-heading"
        className="text-[13px] font-bold text-[#0F223D] border-b border-[#B89A62]/50 pb-1 mb-2 break-after-avoid"
      >
        {settings.tableTitle}
      </h2>
    );
  }

  if (rows.length === 0) {
    blocks.push(
      <div
        key="disb-empty"
        className="rounded border border-dashed border-[#B89A62]/60 bg-[#F7F5F0] p-4 text-center text-[11px] text-[#292D33]/75"
      >
        {isEn
          ? 'No disbursement items added yet. Use the interactive table builder to add items.'
          : 'لم تُضف بنود صرف بعد. استخدم جدول بنود الصرف التفاعلي لإدراج المواد والخدمات.'}
      </div>
    );
    return blocks;
  }

  // Estimate actual rendered pixel height of each row inside 178mm printable A4 column width
  // so each page displays ONE seamless table with ONE repeated header (no mid-page duplicate headers!)
  const chunks: ComputedDisbursementRow[][] = [];
  let currentChunk: ComputedDisbursementRow[] = [];
  let currentPx = 38; // thead height

  const page1CapPx = 560; // safe zone minus ref/date/title/heading
  const nextPageCapPx = 650; // safe zone minus continuation strip

  for (const row of rows) {
    const descLines = showDetails ? Math.max(1, Math.ceil((row.description || '').length / 36)) : 1;
    const itemLines = Math.max(1, Math.ceil((row.itemName || '').length / 18));
    const estRowPx = 18 + Math.max(descLines, itemLines) * 18;
    const cap = chunks.length === 0 ? page1CapPx : nextPageCapPx;

    if (currentChunk.length > 0 && currentPx + estRowPx > cap) {
      chunks.push(currentChunk);
      currentChunk = [];
      currentPx = 38;
    }
    currentChunk.push(row);
    currentPx += estRowPx;
  }
  if (currentChunk.length > 0) chunks.push(currentChunk);

  let globalRowOffset = 0;
  chunks.forEach((slice, sliceIdx) => {
    const startOffset = globalRowOffset;
    globalRowOffset += slice.length;
    blocks.push(
      <div key={`disb-slice-${sliceIdx}`} className="mb-1">
        <table className="w-full border-collapse table-fixed">
          {renderColGroup(`slice-${sliceIdx}`)}
          {renderHeader(`slice-${sliceIdx}`)}
          <tbody>
            {slice.map((row, localIdx) => renderRow(row, startOffset + localIdx))}
          </tbody>
        </table>
      </div>
    );
  });

  // Totals summary kept as an independent break-inside-avoid block with matching colgroup
  if (showLineTotal) {
    blocks.push(
      <div key="disb-totals-block" className="mb-2 break-inside-avoid">
        <table className="w-full border-collapse table-fixed">
          {renderColGroup('totals')}
          <tbody>
            {(computed.discountAmount > 0 || computed.additionalCharges > 0) && (
              <tr className="bg-[#F7F5F0] text-[10.5px]">
                <td
                  colSpan={labelColSpan}
                  className="border border-[#B89A62]/50 px-2.5 py-1.5 text-end font-bold text-[#0F223D]"
                >
                  {isEn ? 'Subtotal' : 'المجموع الفرعي'}
                </td>
                <td
                  dir="ltr"
                  className="border border-[#B89A62]/50 px-2 py-1.5 text-end font-mono tabular-nums font-bold text-[#0F223D] whitespace-nowrap"
                >
                  {formatMinorMoney(computed.subtotalMinor, computed.currency, language)}
                </td>
              </tr>
            )}
            {computed.discountAmount > 0 && (
              <tr className="bg-white text-[10.5px]">
                <td
                  colSpan={labelColSpan}
                  className="border border-[#B89A62]/50 px-2.5 py-1.5 text-end font-semibold text-[#7A5915]"
                >
                  {isEn ? 'Discount' : 'الخصم'}
                </td>
                <td
                  dir="ltr"
                  className="border border-[#B89A62]/50 px-2 py-1.5 text-end font-mono tabular-nums font-semibold text-[#7A5915] whitespace-nowrap"
                >
                  - {formatMinorMoney(computed.discountMinor, computed.currency, language)}
                </td>
              </tr>
            )}
            {computed.additionalCharges > 0 && (
              <tr className="bg-white text-[10.5px]">
                <td
                  colSpan={labelColSpan}
                  className="border border-[#B89A62]/50 px-2.5 py-1.5 text-end font-semibold text-[#0F223D]"
                >
                  {isEn ? 'Additional Charges' : 'الرسوم الإضافية'}
                </td>
                <td
                  dir="ltr"
                  className="border border-[#B89A62]/50 px-2 py-1.5 text-end font-mono tabular-nums font-semibold text-[#0F223D] whitespace-nowrap"
                >
                  + {formatMinorMoney(computed.additionalChargesMinor, computed.currency, language)}
                </td>
              </tr>
            )}
            <tr className="bg-[#0F223D] text-white text-[11.5px]">
              <td
                colSpan={labelColSpan}
                className="border border-[#0F223D] px-2.5 py-2 text-end font-bold"
              >
                {isEn ? 'Final Total' : 'الإجمالي النهائي'}
              </td>
              <td
                dir="ltr"
                className="border border-[#0F223D] px-2 py-2 text-end font-mono tabular-nums font-bold text-[#F5E7C6] whitespace-nowrap"
              >
                {formatMinorMoney(computed.finalTotalMinor, computed.currency, language)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    );
  }

  // Fallback totals box when Line Total column is hidden
  if (!showLineTotal) {
    blocks.push(
      <div
        key="disb-summary-fallback"
        className="mt-2 rounded border border-[#B89A62]/60 bg-[#0F223D] px-3 py-2 text-white flex items-center justify-between text-[11.5px] font-bold break-inside-avoid"
      >
        <span>{isEn ? 'Final Total' : 'الإجمالي النهائي'}</span>
        <span dir="ltr" className="font-mono tabular-nums text-[#F5E7C6]">
          {formatMinorMoney(computed.finalTotalMinor, computed.currency, language)}
        </span>
      </div>
    );
  }

  // Optional Amount in Words (Tafqeet)
  if (settings.showAmountInWords) {
    blocks.push(
      <div
        key="disb-tafqeet"
        className="mt-2 rounded border border-[#B89A62]/50 bg-[#F7F5F0] px-3 py-2 text-[11px] text-[#111318] break-inside-avoid"
      >
        <strong className="text-[#0F223D]">
          {isEn ? 'Total Amount in Words: ' : 'المبلغ الإجمالي كتابةً: '}
        </strong>
        <span>{isEn ? computed.amountInWordsEn : computed.amountInWordsAr}</span>
      </div>
    );
  }

  // Optional Notes below table
  if (settings.notes.trim()) {
    blocks.push(
      <div
        key="disb-notes"
        className="mt-2 rounded border border-[#D8D3C8] px-3 py-2 text-[10.5px] text-[#292D33] whitespace-pre-wrap break-words break-inside-avoid"
      >
        <strong className="text-[#0F223D]">{isEn ? 'Notes: ' : 'ملاحظات: '}</strong>
        {settings.notes}
      </div>
    );
  }

  return blocks;
}

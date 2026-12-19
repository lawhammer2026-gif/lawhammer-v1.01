import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Copy,
  Eraser,
  Lock,
  Plus,
  Settings2,
  Trash2,
} from 'lucide-react';
import {
  clearRow,
  cloneRow,
  createEmptyRow,
  deleteRow,
  formatMinorMoney,
  insertRowBelow,
  moveRow,
  type ComputedDisbursementTable,
  type DisbursementTableRowInput,
  type DisbursementTableSettings,
  type DisbursementTableValidationIssue,
} from '../../lib/disbursementTable';
import type { CurrencyCode } from '../../lib/documents';

interface DisbursementItemsTableBuilderProps {
  rows: DisbursementTableRowInput[];
  settings: DisbursementTableSettings;
  computed: ComputedDisbursementTable;
  issues: DisbursementTableValidationIssue[];
  onChangeRows: (next: DisbursementTableRowInput[]) => void;
  onChangeSettings: (next: DisbursementTableSettings) => void;
  language: 'ar' | 'en';
  disabled?: boolean;
}

export const DisbursementItemsTableBuilder: React.FC<DisbursementItemsTableBuilderProps> = ({
  rows,
  settings,
  computed,
  issues,
  onChangeRows,
  onChangeSettings,
  language,
  disabled = false,
}) => {
  const isEn = language === 'en';
  const [showOptions, setShowOptions] = useState(false);
  const itemNameRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const updateRowField = (
    idx: number,
    patch: Partial<DisbursementTableRowInput>
  ) => {
    const next = rows.map((row, i) => (i === idx ? { ...row, ...patch } : row));
    onChangeRows(next);
  };

  const focusRowSoon = (rowId: string) => {
    window.requestAnimationFrame(() => {
      itemNameRefs.current[rowId]?.focus();
    });
  };

  const handleAddBottom = () => {
    if (disabled) return;
    const added = createEmptyRow(true);
    onChangeRows([...rows, added]);
    focusRowSoon(added.id);
  };

  const handleAddBelow = (idx: number) => {
    if (disabled) return;
    const next = insertRowBelow(rows, idx);
    const created = next[idx + 1];
    onChangeRows(next);
    if (created) focusRowSoon(created.id);
  };

  const handleUnitPriceKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    idx: number
  ) => {
    if (e.key === 'Enter' && !disabled) {
      e.preventDefault();
      handleAddBelow(idx);
    }
  };

  const rowIssueMap = new Map<string, Set<string>>();
  for (const issue of issues) {
    if (issue.rowId && issue.field) {
      if (!rowIssueMap.has(issue.rowId)) rowIssueMap.set(issue.rowId, new Set());
      rowIssueMap.get(issue.rowId)!.add(issue.field);
    }
  }

  return (
    <div
      dir={isEn ? 'ltr' : 'rtl'}
      className="rounded-xl border border-[#B89A62]/40 bg-[#111318] p-3.5 space-y-3 text-xs"
      data-testid="disbursement-table-builder"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
        <div className="flex items-center gap-2">
          <h4 className="font-bold text-[#B89A62] text-[13px]">
            {isEn ? 'Disbursement Items Table' : 'جدول بنود الصرف – Disbursement Items Table'}
          </h4>
          {disabled && (
            <span className="inline-flex items-center gap-1 rounded border border-amber-500/40 bg-amber-950/60 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
              <Lock className="h-3 w-3" />
              {isEn ? 'Locked (Approved/Issued)' : 'مقفل (معتمد / صادر)'}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label={isEn ? 'Currency' : 'العملة'}
            value={settings.currency}
            disabled={disabled}
            onChange={(e) =>
              onChangeSettings({
                ...settings,
                currency: (e.target.value === 'USD' ? 'USD' : 'IQD') as CurrencyCode,
              })
            }
            className="rounded-lg border border-[#B89A62]/40 bg-[#161920] px-2.5 py-1.5 text-[11px] font-bold text-[#B89A62] disabled:opacity-50"
          >
            <option value="IQD">{isEn ? 'IQD — Iraqi Dinar' : 'د.ع — دينار عراقي (IQD)'}</option>
            <option value="USD">{isEn ? 'USD — US Dollar' : 'دولار أمريكي (USD)'}</option>
          </select>

          <button
            type="button"
            onClick={() => setShowOptions((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#161920] px-2.5 py-1.5 text-[11px] font-semibold text-[#E8E6E1] hover:border-[#B89A62] cursor-pointer"
          >
            <Settings2 className="h-3.5 w-3.5 text-[#B89A62]" />
            <span>{isEn ? 'Table Options' : 'خيارات الأعمدة والإعدادات'}</span>
          </button>
        </div>
      </div>

      {/* Collapsible Optional Table Settings */}
      {showOptions && (
        <div className="rounded-lg border border-white/10 bg-[#161920] p-3 space-y-2.5">
          <div>
            <label className="block text-[#E8E6E1]/75 mb-1 text-[11px]">
              {isEn ? 'Custom Table Heading' : 'عنوان الجدول داخل المستند الرسمي'}
            </label>
            <input
              type="text"
              disabled={disabled}
              value={settings.tableTitle}
              onChange={(e) =>
                onChangeSettings({ ...settings, tableTitle: e.target.value })
              }
              className="w-full rounded border border-white/15 bg-[#111318] px-2.5 py-1.5 text-white disabled:opacity-50"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1 text-[11px]">
            {(
              [
                ['showDetails', isEn ? 'Show Details Column' : 'إظهار عمود التفاصيل'],
                ['showQuantity', isEn ? 'Show Quantity Column' : 'إظهار عمود الكمية'],
                ['showUnitPrice', isEn ? 'Show Unit Price Column' : 'إظهار عمود سعر الوحدة'],
                ['showLineTotal', isEn ? 'Show Line Total Column' : 'إظهار عمود الإجمالي'],
                ['showAmountInWords', isEn ? 'Show Amount in Words' : 'إظهار المبلغ كتابةً (تفقيط)'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="inline-flex items-center gap-2 text-[#E8E6E1] cursor-pointer">
                <input
                  type="checkbox"
                  disabled={disabled}
                  checked={settings[key]}
                  onChange={(e) =>
                    onChangeSettings({ ...settings, [key]: e.target.checked })
                  }
                  className="accent-[#B89A62]"
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </div>
      )}

      {/* Validation Alert Summary */}
      {issues.length > 0 && (
        <div
          role="alert"
          className="rounded-lg border border-red-400/40 bg-red-950/45 px-3 py-2 text-[11px] text-red-200 space-y-1"
        >
          {issues.slice(0, 4).map((iss, idx) => (
            <div key={`${iss.code}-${idx}`} className="flex items-center gap-1.5">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{isEn ? iss.messageEn : iss.messageAr}</span>
            </div>
          ))}
          {issues.length > 4 && (
            <p className="text-[10px] text-red-300/80">
              {isEn ? `+${issues.length - 4} more validation issues` : `+${issues.length - 4} ملاحظات أخرى`}
            </p>
          )}
        </div>
      )}

      {/* Interactive Spreadsheet-like Rows Table */}
      <div className="overflow-x-auto rounded-lg border border-white/10">
        <table className="w-full min-w-[640px] border-collapse text-[11px]">
          <thead>
            <tr className="bg-[#0F223D] text-white">
              <th className="w-9 border-b border-e border-white/10 px-1.5 py-2 text-center font-bold">
                {isEn ? '#' : 'ت'}
              </th>
              <th className="min-w-[140px] border-b border-e border-white/10 px-2 py-2 text-start font-bold">
                {isEn ? 'Item *' : 'البند *'}
              </th>
              {settings.showDetails && (
                <th className="min-w-[150px] border-b border-e border-white/10 px-2 py-2 text-start font-bold">
                  {isEn ? 'Details' : 'التفاصيل'}
                </th>
              )}
              {settings.showQuantity && (
                <th className="w-28 border-b border-e border-white/10 px-2 py-2 text-center font-bold">
                  {isEn ? 'Qty' : 'الكمية'}
                </th>
              )}
              {settings.showUnitPrice && (
                <th className="w-32 border-b border-e border-white/10 px-2 py-2 text-center font-bold">
                  {isEn ? 'Unit Price' : 'سعر الوحدة'}
                </th>
              )}
              {settings.showLineTotal && (
                <th className="w-32 border-b border-e border-white/10 px-2 py-2 text-end font-bold">
                  {isEn ? 'Total' : 'الإجمالي'}
                </th>
              )}
              {!disabled && (
                <th className="w-36 border-b border-white/10 px-1.5 py-2 text-center font-bold">
                  {isEn ? 'Actions' : 'تحكم'}
                </th>
              )}
            </tr>
          </thead>

          <tbody>
            {rows.map((row, idx) => {
              const comp = computed.rows[idx];
              const fieldErrors = rowIssueMap.get(row.id);

              return (
                <tr
                  key={row.id}
                  data-testid={`disb-row-${idx}`}
                  className="border-b border-white/10 bg-[#161920] hover:bg-[#1B1F28] align-top"
                >
                  <td className="border-e border-white/10 px-1.5 py-2 text-center font-mono text-[#B89A62] font-bold">
                    {idx + 1}
                  </td>

                  {/* Item Name */}
                  <td className="border-e border-white/10 p-1.5">
                    <input
                      ref={(el) => {
                        itemNameRefs.current[row.id] = el;
                      }}
                      type="text"
                      disabled={disabled}
                      data-testid={`disb-item-name-${idx}`}
                      placeholder={isEn ? 'Expense or service...' : 'اسم المادة أو الخدمة...'}
                      value={row.itemName}
                      onChange={(e) => updateRowField(idx, { itemName: e.target.value })}
                      className={`w-full rounded border bg-[#111318] px-2 py-1.5 text-white placeholder:text-white/30 focus:outline-none focus:border-[#B89A62] disabled:opacity-60 ${
                        fieldErrors?.has('itemName') ? 'border-red-500' : 'border-white/15'
                      }`}
                    />
                  </td>

                  {/* Description */}
                  {settings.showDetails && (
                    <td className="border-e border-white/10 p-1.5">
                      <textarea
                        rows={1}
                        disabled={disabled}
                        data-testid={`disb-item-desc-${idx}`}
                        placeholder={isEn ? 'Detailed notes...' : 'شرح تفصيلي للبند...'}
                        value={row.description}
                        onChange={(e) => updateRowField(idx, { description: e.target.value })}
                        className="w-full resize-y min-h-[30px] rounded border border-white/15 bg-[#111318] px-2 py-1.5 text-white placeholder:text-white/30 focus:outline-none focus:border-[#B89A62] disabled:opacity-60"
                      />
                    </td>
                  )}

                  {/* Quantity + Lump-sum Toggle */}
                  {settings.showQuantity && (
                    <td className="border-e border-white/10 p-1.5">
                      <div className="space-y-1">
                        <input
                          type="number"
                          step="any"
                          min="0"
                          dir="ltr"
                          disabled={disabled || !row.useQuantity}
                          data-testid={`disb-item-qty-${idx}`}
                          value={row.useQuantity ? row.quantity : 1}
                          onChange={(e) => updateRowField(idx, { quantity: e.target.value })}
                          className={`w-full rounded border bg-[#111318] px-2 py-1.5 text-center font-mono tabular-nums text-white focus:outline-none focus:border-[#B89A62] disabled:opacity-40 ${
                            fieldErrors?.has('quantity') ? 'border-red-500' : 'border-white/15'
                          }`}
                        />
                        {!disabled && (
                          <label className="flex items-center justify-center gap-1 text-[9.5px] text-[#E8E6E1]/65 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={!row.useQuantity}
                              onChange={(e) =>
                                updateRowField(idx, {
                                  useQuantity: !e.target.checked,
                                  quantity: e.target.checked ? 1 : row.quantity,
                                })
                              }
                              className="accent-[#B89A62]"
                            />
                            <span>{isEn ? 'Flat (×1)' : 'بدون كمية'}</span>
                          </label>
                        )}
                      </div>
                    </td>
                  )}

                  {/* Unit Price (Enter adds new row below!) */}
                  {settings.showUnitPrice && (
                    <td className="border-e border-white/10 p-1.5">
                      <input
                        type="number"
                        step={settings.currency === 'USD' ? '0.01' : '1'}
                        min="0"
                        dir="ltr"
                        disabled={disabled}
                        data-testid={`disb-item-price-${idx}`}
                        placeholder="0"
                        value={row.unitPrice}
                        onChange={(e) => updateRowField(idx, { unitPrice: e.target.value })}
                        onKeyDown={(e) => handleUnitPriceKeyDown(e, idx)}
                        title={
                          isEn
                            ? 'Press Enter to add a new row below'
                            : 'اضغط Enter لإضافة صف جديد مباشرة'
                        }
                        className={`w-full rounded border bg-[#111318] px-2 py-1.5 text-end font-mono tabular-nums text-white focus:outline-none focus:border-[#B89A62] disabled:opacity-60 ${
                          fieldErrors?.has('unitPrice') ? 'border-red-500' : 'border-white/15'
                        }`}
                      />
                    </td>
                  )}

                  {/* Auto-calculated Line Total */}
                  {settings.showLineTotal && (
                    <td
                      dir="ltr"
                      data-testid={`disb-item-total-${idx}`}
                      className="border-e border-white/10 px-2 py-2.5 text-end font-mono font-bold tabular-nums text-[#F5E7C6] whitespace-nowrap"
                    >
                      {formatMinorMoney(comp?.lineTotalMinor ?? '0', settings.currency, isEn ? 'en' : 'ar')}
                    </td>
                  )}

                  {/* Row Actions */}
                  {!disabled && (
                    <td className="px-1 py-1.5">
                      <div className="flex items-center justify-center gap-0.5 flex-wrap">
                        <button
                          type="button"
                          onClick={() => handleAddBelow(idx)}
                          title={isEn ? 'Add row below' : 'إضافة صف أسفل'}
                          className="rounded p-1 text-emerald-300 hover:bg-white/10 cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onChangeRows(cloneRow(rows, idx))}
                          title={isEn ? 'Duplicate row' : 'تكرار الصف'}
                          className="rounded p-1 text-sky-300 hover:bg-white/10 cursor-pointer"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => onChangeRows(moveRow(rows, idx, idx - 1))}
                          title={isEn ? 'Move up' : 'تحريك لأعلى'}
                          className="rounded p-1 text-[#E8E6E1] hover:bg-white/10 disabled:opacity-25 cursor-pointer"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === rows.length - 1}
                          onClick={() => onChangeRows(moveRow(rows, idx, idx + 1))}
                          title={isEn ? 'Move down' : 'تحريك لأسفل'}
                          className="rounded p-1 text-[#E8E6E1] hover:bg-white/10 disabled:opacity-25 cursor-pointer"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onChangeRows(clearRow(rows, idx))}
                          title={isEn ? 'Clear row' : 'مسح محتوى الصف'}
                          className="rounded p-1 text-amber-300 hover:bg-white/10 cursor-pointer"
                        >
                          <Eraser className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onChangeRows(deleteRow(rows, idx))}
                          title={isEn ? 'Delete row' : 'حذف الصف'}
                          className="rounded p-1 text-red-400 hover:bg-red-950/60 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              );
            })}

            {rows.length === 0 && (
              <tr>
                <td
                  colSpan={7}
                  className="bg-[#161920] px-4 py-6 text-center text-[#E8E6E1]/60"
                >
                  {isEn
                    ? 'No items yet. Click "+ Add New Item" to start building your disbursement table.'
                    : 'لا توجد بنود صرف بعد. اضغط «+ إضافة بند جديد» للبدء.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Add Item Button + Tip */}
      {!disabled && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            data-testid="btn-add-disb-row"
            onClick={handleAddBottom}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#B89A62] px-3.5 py-2 text-xs font-bold text-[#111318] hover:bg-[#cbb07d] cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>{isEn ? '+ Add New Item' : '+ إضافة بند جديد'}</span>
          </button>
          <span className="text-[10px] text-[#E8E6E1]/55">
            {isEn
              ? 'Tip: Use Tab to move across cells, Enter on Unit Price to add a row.'
              : 'ملاحظة: استخدم زر Tab للتنقل السريع، وEnter في خانة السعر لإضافة بند جديد.'}
          </span>
        </div>
      )}

      {/* Adjustments, Notes & Summary Totals */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 border-t border-white/10 pt-3">
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10.5px] text-[#E8E6E1]/75 mb-1">
                {isEn ? 'Discount (Optional)' : 'الخصم (اختياري)'}
              </label>
              <input
                type="number"
                step={settings.currency === 'USD' ? '0.01' : '1'}
                min="0"
                dir="ltr"
                disabled={disabled}
                value={settings.discountAmount}
                onChange={(e) =>
                  onChangeSettings({ ...settings, discountAmount: e.target.value })
                }
                className="w-full rounded border border-white/15 bg-[#161920] px-2.5 py-1.5 text-end font-mono tabular-nums text-white disabled:opacity-50"
              />
            </div>
            <div>
              <label className="block text-[10.5px] text-[#E8E6E1]/75 mb-1">
                {isEn ? 'Additional Charges' : 'رسوم إضافية (اختياري)'}
              </label>
              <input
                type="number"
                step={settings.currency === 'USD' ? '0.01' : '1'}
                min="0"
                dir="ltr"
                disabled={disabled}
                value={settings.additionalCharges}
                onChange={(e) =>
                  onChangeSettings({ ...settings, additionalCharges: e.target.value })
                }
                className="w-full rounded border border-white/15 bg-[#161920] px-2.5 py-1.5 text-end font-mono tabular-nums text-white disabled:opacity-50"
              />
            </div>
          </div>

          <div>
            <label className="block text-[10.5px] text-[#E8E6E1]/75 mb-1">
              {isEn ? 'Notes Below Table' : 'ملاحظات أسفل جدول الصرف'}
            </label>
            <textarea
              rows={2}
              disabled={disabled}
              placeholder={
                isEn
                  ? 'Optional remarks printed beneath the table...'
                  : 'أي ملاحظات توضيحية تظهر أسفل الجدول في الطباعة...'
              }
              value={settings.notes}
              onChange={(e) => onChangeSettings({ ...settings, notes: e.target.value })}
              className="w-full rounded border border-white/15 bg-[#161920] px-2.5 py-1.5 text-white placeholder:text-white/30 disabled:opacity-50"
            />
          </div>
        </div>

        {/* Live Totals Summary Card */}
        <div className="rounded-lg border border-[#B89A62]/40 bg-[#0F223D]/40 p-3 space-y-1.5 flex flex-col justify-between">
          <div className="space-y-1.5 text-[11.5px]">
            <div className="flex items-center justify-between gap-2 text-[#E8E6E1]/85">
              <span>{isEn ? 'Subtotal' : 'المجموع الفرعي'}</span>
              <span dir="ltr" className="font-mono tabular-nums font-semibold">
                {formatMinorMoney(computed.subtotalMinor, settings.currency, isEn ? 'en' : 'ar')}
              </span>
            </div>
            {computed.discountAmount > 0 && (
              <div className="flex items-center justify-between gap-2 text-amber-200">
                <span>{isEn ? 'Discount' : 'الخصم'}</span>
                <span dir="ltr" className="font-mono tabular-nums font-semibold">
                  - {formatMinorMoney(computed.discountMinor, settings.currency, isEn ? 'en' : 'ar')}
                </span>
              </div>
            )}
            {computed.additionalCharges > 0 && (
              <div className="flex items-center justify-between gap-2 text-sky-200">
                <span>{isEn ? 'Additional Charges' : 'الرسوم الإضافية'}</span>
                <span dir="ltr" className="font-mono tabular-nums font-semibold">
                  + {formatMinorMoney(computed.additionalChargesMinor, settings.currency, isEn ? 'en' : 'ar')}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between gap-2 border-t border-[#B89A62]/40 pt-2 text-[13.5px] font-bold text-[#F5E7C6]">
              <span>{isEn ? 'Final Total' : 'الإجمالي النهائي'}</span>
              <span dir="ltr" data-testid="disb-final-total" className="font-mono tabular-nums">
                {formatMinorMoney(computed.finalTotalMinor, settings.currency, isEn ? 'en' : 'ar')}
              </span>
            </div>
          </div>

          {settings.showAmountInWords && (
            <p className="border-t border-white/10 pt-2 text-[10.5px] leading-relaxed text-[#E8E6E1]/80">
              <strong className="text-[#B89A62]">{isEn ? 'In words: ' : 'كتابةً: '}</strong>
              {isEn ? computed.amountInWordsEn : computed.amountInWordsAr}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

import {
  amountToArabicWords,
  amountToEnglishWords,
  type CurrencyCode,
} from './documents';

export interface DisbursementTableRowInput {
  id: string;
  itemName: string;
  description: string;
  useQuantity: boolean;
  quantity: string | number;
  unitPrice: string | number;
}

export interface DisbursementTableSettings {
  tableTitle: string;
  currency: CurrencyCode;
  showQuantity: boolean;
  showUnitPrice: boolean;
  showDetails: boolean;
  showLineTotal: boolean;
  showAmountInWords: boolean;
  discountAmount: string | number;
  additionalCharges: string | number;
  notes: string;
}

export interface ComputedDisbursementRow {
  id: string;
  rowNumber: number;
  itemName: string;
  description: string;
  useQuantity: boolean;
  quantity: number;
  quantityScaled: string; // exact BigInt string scaled by QTY_SCALE (10^3)
  unitPrice: number;
  unitPriceMinor: string; // exact BigInt string in minor units (IQD=1, USD=100)
  lineTotal: number;
  lineTotalMinor: string; // exact BigInt string in minor units
  hasError: boolean;
  errorFields: Array<'itemName' | 'quantity' | 'unitPrice'>;
  errorMessageAr?: string;
  errorMessageEn?: string;
}

export interface ComputedDisbursementTable {
  currency: CurrencyCode;
  rows: ComputedDisbursementRow[];
  validRowCount: number;
  subtotal: number;
  subtotalMinor: string;
  discountAmount: number;
  discountMinor: string;
  additionalCharges: number;
  additionalChargesMinor: string;
  finalTotal: number;
  finalTotalMinor: string;
  amountInWordsAr: string;
  amountInWordsEn: string;
  hasNegativeFinalTotal: boolean;
}

export interface DisbursementTableValidationIssue {
  code:
    | 'EMPTY_TABLE'
    | 'MISSING_ITEM_NAME'
    | 'INVALID_QUANTITY'
    | 'NEGATIVE_QUANTITY'
    | 'INVALID_PRICE'
    | 'NEGATIVE_PRICE'
    | 'NEGATIVE_DISCOUNT'
    | 'NEGATIVE_CHARGES'
    | 'DISCOUNT_EXCEEDS_TOTAL';
  rowIndex?: number;
  rowId?: string;
  field?: 'itemName' | 'quantity' | 'unitPrice' | 'discountAmount' | 'additionalCharges';
  messageAr: string;
  messageEn: string;
}

export const DEFAULT_DISBURSEMENT_TABLE_TITLE = 'جدول بنود الصرف – Disbursement Items Table';

export const DEFAULT_DISBURSEMENT_TABLE_SETTINGS: DisbursementTableSettings = {
  tableTitle: DEFAULT_DISBURSEMENT_TABLE_TITLE,
  currency: 'IQD',
  showQuantity: true,
  showUnitPrice: true,
  showDetails: true,
  showLineTotal: true,
  showAmountInWords: true,
  discountAmount: 0,
  additionalCharges: 0,
  notes: '',
};

const QTY_DECIMALS = 3;
const QTY_FACTOR = 1000n; // 10^3 exact scale for quantities (e.g., 2.5 -> 2500n)

export function getCurrencyMinorDecimals(currency: CurrencyCode): number {
  return currency === 'USD' ? 2 : 0;
}

export function getCurrencyMinorFactor(currency: CurrencyCode): bigint {
  return currency === 'USD' ? 100n : 1n;
}

/**
 * Exact decimal string parser into scaled BigInt.
 * Rejects NaN, Infinity, malformed strings, and avoids IEEE-754 floating-point errors.
 */
export function parseDecimalToScaledBigInt(
  raw: string | number | null | undefined,
  decimals: number
): { ok: true; value: bigint; isNegative: boolean } | { ok: false; reason: 'invalid' } {
  if (raw === null || raw === undefined) return { ok: true, value: 0n, isNegative: false };
  const text = String(raw).trim().replace(/,/g, '').replace(/\u066B/g, '.').replace(/\u066C/g, '');
  if (text === '') return { ok: true, value: 0n, isNegative: false };

  // Normalize Arabic-Indic digits (٠-٩) to ASCII (0-9)
  const normalized = text.replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660));

  if (!/^-?\d+(\.\d+)?$/.test(normalized)) {
    return { ok: false, reason: 'invalid' };
  }

  const isNegative = normalized.startsWith('-');
  const unsigned = isNegative ? normalized.slice(1) : normalized;
  const [intPart, fracPart = ''] = unsigned.split('.');

  const scale = 10n ** BigInt(decimals);
  const paddedFrac = fracPart.slice(0, decimals).padEnd(decimals, '0');
  const extraDigit = fracPart.length > decimals ? Number(fracPart[decimals]) : 0;

  let scaled = BigInt(intPart || '0') * scale + BigInt(paddedFrac || '0');
  // Half-up rounding strictly on truncated extra digit if user entered more decimals than currency supports
  if (extraDigit >= 5) {
    scaled += 1n;
  }

  if (isNegative && scaled > 0n) {
    scaled = -scaled;
  }

  return { ok: true, value: scaled, isNegative: scaled < 0n };
}

/**
 * Convert scaled BigInt back to exact JS number for API/UI formatting without float artifacts.
 */
export function scaledBigIntToNumber(val: bigint, decimals: number): number {
  if (decimals === 0) return Number(val);
  const negative = val < 0n;
  const abs = negative ? -val : val;
  const scale = 10n ** BigInt(decimals);
  const whole = abs / scale;
  const frac = (abs % scale).toString().padStart(decimals, '0');
  return Number(`${negative ? '-' : ''}${whole}.${frac}`);
}

/**
 * Format exact minor-unit amount with tabular separators and currency label.
 */
export function formatMinorMoney(
  minor: bigint | string | number,
  currency: CurrencyCode,
  language: 'ar' | 'en' = 'ar'
): string {
  const decimals = getCurrencyMinorDecimals(currency);
  const bi = typeof minor === 'bigint' ? minor : BigInt(String(minor).split('.')[0] || '0');
  const negative = bi < 0n;
  const abs = negative ? -bi : bi;
  const scale = 10n ** BigInt(decimals);
  const whole = abs / scale;
  const wholeFormatted = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const fracPart = decimals > 0 ? `.${(abs % scale).toString().padStart(decimals, '0')}` : '';
  const sign = negative ? '-' : '';
  const unit =
    currency === 'USD'
      ? language === 'en'
        ? 'USD'
        : 'دولار'
      : language === 'en'
      ? 'IQD'
      : 'د.ع';
  return `${sign}${wholeFormatted}${fracPart} ${unit}`;
}

export function formatExactQuantity(qty: string | number, useQuantity: boolean): string {
  if (!useQuantity) return '—';
  const parsed = parseDecimalToScaledBigInt(qty, QTY_DECIMALS);
  if (!parsed.ok) return String(qty);
  const num = scaledBigIntToNumber(parsed.value, QTY_DECIMALS);
  return Number.isInteger(num) ? String(num) : String(num);
}

/**
 * Half-up BigInt multiplication for (qtyScaled * unitPriceMinor) / 1000
 */
function multiplyQtyByUnitPrice(qtyScaled: bigint, unitPriceMinor: bigint): bigint {
  const product = qtyScaled * unitPriceMinor;
  if (product >= 0n) {
    return (product + QTY_FACTOR / 2n) / QTY_FACTOR;
  }
  return -((-product + QTY_FACTOR / 2n) / QTY_FACTOR);
}

export function computeDisbursementTable(
  rowsInput: DisbursementTableRowInput[],
  settingsInput: Partial<DisbursementTableSettings> = {}
): ComputedDisbursementTable {
  const currency: CurrencyCode = settingsInput.currency === 'USD' ? 'USD' : 'IQD';
  const minorDecimals = getCurrencyMinorDecimals(currency);

  let subtotalMinor = 0n;
  let validRowCount = 0;

  const rows: ComputedDisbursementRow[] = rowsInput.map((row, index) => {
    const errorFields: Array<'itemName' | 'quantity' | 'unitPrice'> = [];
    let errorMessageAr = '';
    let errorMessageEn = '';

    const itemName = String(row.itemName ?? '').trim();
    const description = String(row.description ?? '').trim();
    const useQuantity = row.useQuantity !== false;

    const rawQty = useQuantity ? row.quantity : 1;
    const qtyParsed = parseDecimalToScaledBigInt(rawQty, QTY_DECIMALS);
    const priceParsed = parseDecimalToScaledBigInt(row.unitPrice, minorDecimals);

    let qtyScaled = 1n * QTY_FACTOR;
    if (!qtyParsed.ok) {
      errorFields.push('quantity');
      errorMessageAr = 'الكمية غير صالحة.';
      errorMessageEn = 'Invalid quantity.';
      qtyScaled = 0n;
    } else if (qtyParsed.isNegative) {
      errorFields.push('quantity');
      errorMessageAr = 'لا يُسمح بكمية سالبة.';
      errorMessageEn = 'Negative quantity is not allowed.';
      qtyScaled = 0n;
    } else {
      qtyScaled = useQuantity ? qtyParsed.value : QTY_FACTOR;
    }

    let unitPriceMinor = 0n;
    if (!priceParsed.ok) {
      errorFields.push('unitPrice');
      errorMessageAr = errorMessageAr || 'سعر الوحدة غير صالح.';
      errorMessageEn = errorMessageEn || 'Invalid unit price.';
    } else if (priceParsed.isNegative) {
      errorFields.push('unitPrice');
      errorMessageAr = errorMessageAr || 'لا يُسمح بسعر سالب.';
      errorMessageEn = errorMessageEn || 'Negative unit price is not allowed.';
    } else {
      unitPriceMinor = priceParsed.value;
    }

    // Track non-blank rows that have valid price/qty
    const rowHasAnyContent =
      itemName.length > 0 ||
      description.length > 0 ||
      unitPriceMinor > 0n;

    if (rowHasAnyContent && itemName.length === 0) {
      errorFields.push('itemName');
      errorMessageAr = errorMessageAr || 'اسم البند مطلوب.';
      errorMessageEn = errorMessageEn || 'Item name is required.';
    }

    const lineTotalMinor =
      errorFields.includes('quantity') || errorFields.includes('unitPrice')
        ? 0n
        : multiplyQtyByUnitPrice(qtyScaled, unitPriceMinor);

    subtotalMinor += lineTotalMinor;
    if (itemName.length > 0 && errorFields.length === 0) {
      validRowCount += 1;
    }

    return {
      id: row.id,
      rowNumber: index + 1,
      itemName,
      description,
      useQuantity,
      quantity: scaledBigIntToNumber(qtyScaled, QTY_DECIMALS),
      quantityScaled: qtyScaled.toString(),
      unitPrice: scaledBigIntToNumber(unitPriceMinor, minorDecimals),
      unitPriceMinor: unitPriceMinor.toString(),
      lineTotal: scaledBigIntToNumber(lineTotalMinor, minorDecimals),
      lineTotalMinor: lineTotalMinor.toString(),
      hasError: errorFields.length > 0,
      errorFields,
      errorMessageAr: errorMessageAr || undefined,
      errorMessageEn: errorMessageEn || undefined,
    };
  });

  const discountParsed = parseDecimalToScaledBigInt(settingsInput.discountAmount ?? 0, minorDecimals);
  const discountMinor = discountParsed.ok && !discountParsed.isNegative ? discountParsed.value : 0n;

  const chargesParsed = parseDecimalToScaledBigInt(settingsInput.additionalCharges ?? 0, minorDecimals);
  const additionalChargesMinor = chargesParsed.ok && !chargesParsed.isNegative ? chargesParsed.value : 0n;

  const rawFinalMinor = subtotalMinor - discountMinor + additionalChargesMinor;
  const hasNegativeFinalTotal = rawFinalMinor < 0n;
  const finalTotalMinor = rawFinalMinor < 0n ? 0n : rawFinalMinor;

  const subtotal = scaledBigIntToNumber(subtotalMinor, minorDecimals);
  const discountAmount = scaledBigIntToNumber(discountMinor, minorDecimals);
  const additionalCharges = scaledBigIntToNumber(additionalChargesMinor, minorDecimals);
  const finalTotal = scaledBigIntToNumber(finalTotalMinor, minorDecimals);

  return {
    currency,
    rows,
    validRowCount,
    subtotal,
    subtotalMinor: subtotalMinor.toString(),
    discountAmount,
    discountMinor: discountMinor.toString(),
    additionalCharges,
    additionalChargesMinor: additionalChargesMinor.toString(),
    finalTotal,
    finalTotalMinor: finalTotalMinor.toString(),
    amountInWordsAr: amountToArabicWords(finalTotal, currency),
    amountInWordsEn: amountToEnglishWords(finalTotal, currency),
    hasNegativeFinalTotal,
  };
}

export function validateDisbursementTable(
  rowsInput: DisbursementTableRowInput[],
  settingsInput: Partial<DisbursementTableSettings> = {},
  options: { requireNonEmpty?: boolean } = {}
): DisbursementTableValidationIssue[] {
  const issues: DisbursementTableValidationIssue[] = [];
  const currency: CurrencyCode = settingsInput.currency === 'USD' ? 'USD' : 'IQD';
  const minorDecimals = getCurrencyMinorDecimals(currency);

  const nonEmptyRows = rowsInput.filter((r) => {
    const hasName = String(r.itemName ?? '').trim().length > 0;
    const hasDesc = String(r.description ?? '').trim().length > 0;
    const price = parseDecimalToScaledBigInt(r.unitPrice, minorDecimals);
    const hasPrice = price.ok && price.value !== 0n;
    return hasName || hasDesc || hasPrice;
  });

  if (options.requireNonEmpty && nonEmptyRows.length === 0) {
    issues.push({
      code: 'EMPTY_TABLE',
      messageAr: 'لا يمكن اعتماد جدول صرف فارغ. يرجى إضافة بند واحد صحيح على الأقل.',
      messageEn: 'Cannot approve an empty disbursement table. Add at least one valid item.',
    });
  }

  let subtotalMinor = 0n;

  rowsInput.forEach((row, index) => {
    const itemName = String(row.itemName ?? '').trim();
    const description = String(row.description ?? '').trim();
    const useQuantity = row.useQuantity !== false;

    const qtyParsed = useQuantity
      ? parseDecimalToScaledBigInt(row.quantity, QTY_DECIMALS)
      : { ok: true as const, value: QTY_FACTOR, isNegative: false };
    const priceParsed = parseDecimalToScaledBigInt(row.unitPrice, minorDecimals);

    const isTouched =
      itemName.length > 0 ||
      description.length > 0 ||
      !priceParsed.ok ||
      priceParsed.value !== 0n ||
      !qtyParsed.ok ||
      qtyParsed.isNegative;

    if (!isTouched) return;

    if (!itemName) {
      issues.push({
        code: 'MISSING_ITEM_NAME',
        rowIndex: index,
        rowId: row.id,
        field: 'itemName',
        messageAr: `الصف ${index + 1}: اسم البند مطلوب.`,
        messageEn: `Row ${index + 1}: Item name is required.`,
      });
    }

    if (!qtyParsed.ok) {
      issues.push({
        code: 'INVALID_QUANTITY',
        rowIndex: index,
        rowId: row.id,
        field: 'quantity',
        messageAr: `الصف ${index + 1}: قيمة الكمية غير صالحة.`,
        messageEn: `Row ${index + 1}: Quantity must be a valid number.`,
      });
    } else if (qtyParsed.isNegative) {
      issues.push({
        code: 'NEGATIVE_QUANTITY',
        rowIndex: index,
        rowId: row.id,
        field: 'quantity',
        messageAr: `الصف ${index + 1}: لا يُسمح بكمية سالبة.`,
        messageEn: `Row ${index + 1}: Negative quantity is not allowed.`,
      });
    }

    if (!priceParsed.ok) {
      issues.push({
        code: 'INVALID_PRICE',
        rowIndex: index,
        rowId: row.id,
        field: 'unitPrice',
        messageAr: `الصف ${index + 1}: سعر الوحدة غير صالح.`,
        messageEn: `Row ${index + 1}: Unit price must be a valid number.`,
      });
    } else if (priceParsed.isNegative) {
      issues.push({
        code: 'NEGATIVE_PRICE',
        rowIndex: index,
        rowId: row.id,
        field: 'unitPrice',
        messageAr: `الصف ${index + 1}: لا يُسمح بسعر سالب.`,
        messageEn: `Row ${index + 1}: Negative unit price is not allowed.`,
      });
    }

    if (qtyParsed.ok && !qtyParsed.isNegative && priceParsed.ok && !priceParsed.isNegative) {
      subtotalMinor += multiplyQtyByUnitPrice(qtyParsed.value, priceParsed.value);
    }
  });

  const discountParsed = parseDecimalToScaledBigInt(settingsInput.discountAmount ?? 0, minorDecimals);
  if (!discountParsed.ok || discountParsed.isNegative) {
    issues.push({
      code: 'NEGATIVE_DISCOUNT',
      field: 'discountAmount',
      messageAr: 'قيمة الخصم يجب أن تكون صفراً أو موجبة.',
      messageEn: 'Discount amount must be zero or positive.',
    });
  }

  const chargesParsed = parseDecimalToScaledBigInt(settingsInput.additionalCharges ?? 0, minorDecimals);
  if (!chargesParsed.ok || chargesParsed.isNegative) {
    issues.push({
      code: 'NEGATIVE_CHARGES',
      field: 'additionalCharges',
      messageAr: 'قيمة الرسوم الإضافية يجب أن تكون صفراً أو موجبة.',
      messageEn: 'Additional charges must be zero or positive.',
    });
  }

  if (discountParsed.ok && !discountParsed.isNegative && chargesParsed.ok && !chargesParsed.isNegative) {
    if (subtotalMinor - discountParsed.value + chargesParsed.value < 0n) {
      issues.push({
        code: 'DISCOUNT_EXCEEDS_TOTAL',
        field: 'discountAmount',
        messageAr: 'قيمة الخصم تتجاوز إجمالي البنود والرسوم الإضافية.',
        messageEn: 'Discount exceeds subtotal plus additional charges.',
      });
    }
  }

  return issues;
}

// =========================================================================
// Pure Row Manipulation Helpers
// =========================================================================
let localRowCounter = 0;

export function generateRowId(): string {
  localRowCounter += 1;
  return `row-${Date.now().toString(36)}-${localRowCounter}-${Math.random().toString(36).slice(2, 6)}`;
}

export function createEmptyRow(useQuantity = true): DisbursementTableRowInput {
  return {
    id: generateRowId(),
    itemName: '',
    description: '',
    useQuantity,
    quantity: 1,
    unitPrice: '',
  };
}

export function insertRowBelow(
  rows: DisbursementTableRowInput[],
  index: number
): DisbursementTableRowInput[] {
  const next = [...rows];
  next.splice(index + 1, 0, createEmptyRow());
  return next;
}

export function cloneRow(
  rows: DisbursementTableRowInput[],
  index: number
): DisbursementTableRowInput[] {
  const target = rows[index];
  if (!target) return rows;
  const copy: DisbursementTableRowInput = {
    ...target,
    id: generateRowId(),
  };
  const next = [...rows];
  next.splice(index + 1, 0, copy);
  return next;
}

export function clearRow(
  rows: DisbursementTableRowInput[],
  index: number
): DisbursementTableRowInput[] {
  return rows.map((row, idx) =>
    idx === index
      ? {
          ...row,
          itemName: '',
          description: '',
          useQuantity: true,
          quantity: 1,
          unitPrice: '',
        }
      : row
  );
}

export function deleteRow(
  rows: DisbursementTableRowInput[],
  index: number
): DisbursementTableRowInput[] {
  return rows.filter((_, idx) => idx !== index);
}

export function moveRow(
  rows: DisbursementTableRowInput[],
  fromIndex: number,
  toIndex: number
): DisbursementTableRowInput[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= rows.length ||
    toIndex >= rows.length ||
    fromIndex === toIndex
  ) {
    return rows;
  }
  const next = [...rows];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

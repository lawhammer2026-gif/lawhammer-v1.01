import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  clearRow,
  cloneRow,
  computeDisbursementTable,
  createEmptyRow,
  deleteRow,
  formatMinorMoney,
  insertRowBelow,
  moveRow,
  parseDecimalToScaledBigInt,
  validateDisbursementTable,
} from './disbursementTable';

describe('Disbursement Table Builder — Decimal-Safe Financial Engine', () => {
  it('computes exact IQD totals matching the 105,000 IQD example without floats', () => {
    const rows = [
      { id: '1', itemName: 'رسوم تسجيل دعوى', description: 'محكمة بداءة الكرخ', useQuantity: true, quantity: 1, unitPrice: 50000 },
      { id: '2', itemName: 'استنساخ مستندات', description: 'ملف إضبارة', useQuantity: true, quantity: 2, unitPrice: 15000 },
      { id: '3', itemName: 'نقل ومراجعات', description: 'بغداد', useQuantity: true, quantity: 1, unitPrice: 25000 },
    ];
    const res = computeDisbursementTable(rows, { currency: 'IQD', discountAmount: 0, additionalCharges: 0 });
    assert.equal(res.rows[0].lineTotal, 50000);
    assert.equal(res.rows[1].lineTotal, 30000);
    assert.equal(res.rows[2].lineTotal, 25000);
    assert.equal(res.subtotal, 105000);
    assert.equal(res.finalTotal, 105000);
    assert.equal(res.finalTotalMinor, '105000');
    assert.equal(res.validRowCount, 3);
    assert.match(res.amountInWordsAr, /مائة وخمسة آلاف دينار عراقي لا غير/);
    assert.equal(formatMinorMoney(res.finalTotalMinor, 'IQD', 'ar'), '105,000 د.ع');
  });

  it('eliminates IEEE-754 floating-point drift on USD cents and fractional quantities', () => {
    const rows = [
      { id: 'a', itemName: 'Filing A', description: '', useQuantity: true, quantity: 1, unitPrice: '0.1' },
      { id: 'b', itemName: 'Filing B', description: '', useQuantity: true, quantity: 1, unitPrice: '0.2' },
      { id: 'c', itemName: 'Translation', description: 'Certified', useQuantity: true, quantity: 3, unitPrice: '10000.33' },
      { id: 'd', itemName: 'Hours', description: 'Counsel', useQuantity: true, quantity: '2.5', unitPrice: '150.10' },
    ];
    const res = computeDisbursementTable(rows, { currency: 'USD', discountAmount: '0.25', additionalCharges: '12.50' });
    // 0.10 + 0.20 = 0.30; 3*10000.33 = 30000.99; 2.5*150.10 = 375.25
    // Subtotal = 30376.54; Final = 30376.54 - 0.25 + 12.50 = 30388.79
    assert.equal(res.rows[0].lineTotalMinor, '10');
    assert.equal(res.rows[1].lineTotalMinor, '20');
    assert.equal(res.rows[2].lineTotalMinor, '3000099');
    assert.equal(res.rows[3].lineTotalMinor, '37525');
    assert.equal(res.subtotalMinor, '3037654');
    assert.equal(res.subtotal, 30376.54);
    assert.equal(res.finalTotalMinor, '3038879');
    assert.equal(res.finalTotal, 30388.79);
    assert.equal(formatMinorMoney(res.finalTotalMinor, 'USD', 'en'), '30,388.79 USD');
  });

  it('treats useQuantity=false rows as quantity 1', () => {
    const res = computeDisbursementTable(
      [{ id: '1', itemName: 'مبلغ مقطوع', description: 'رسم شامل', useQuantity: false, quantity: 99, unitPrice: 75000 }],
      { currency: 'IQD' }
    );
    assert.equal(res.rows[0].quantity, 1);
    assert.equal(res.rows[0].lineTotal, 75000);
    assert.equal(res.finalTotal, 75000);
  });

  it('applies discount and additional charges and normalizes Arabic-Indic digits', () => {
    const parsed = parseDecimalToScaledBigInt('١٢٥٠٠', 0);
    assert.equal(parsed.ok, true);
    if (parsed.ok) assert.equal(parsed.value, 12500n);

    const res = computeDisbursementTable(
      [{ id: '1', itemName: 'رسم', description: '', useQuantity: true, quantity: '٢', unitPrice: '٥٠٠٠٠' }],
      { currency: 'IQD', discountAmount: '10000', additionalCharges: '5000' }
    );
    assert.equal(res.subtotal, 100000);
    assert.equal(res.discountAmount, 10000);
    assert.equal(res.additionalCharges, 5000);
    assert.equal(res.finalTotal, 95000);
  });

  it('rejects negative quantities, negative prices, negative discount, negative charges, and excess discount', () => {
    const issues = validateDisbursementTable(
      [
        { id: '1', itemName: 'بند', description: '', useQuantity: true, quantity: -2, unitPrice: 1000 },
        { id: '2', itemName: 'بند آخر', description: '', useQuantity: true, quantity: 1, unitPrice: -500 },
      ],
      { currency: 'IQD', discountAmount: -10, additionalCharges: -5 }
    );
    const codes = issues.map((i) => i.code);
    assert.ok(codes.includes('NEGATIVE_QUANTITY'));
    assert.ok(codes.includes('NEGATIVE_PRICE'));
    assert.ok(codes.includes('NEGATIVE_DISCOUNT'));
    assert.ok(codes.includes('NEGATIVE_CHARGES'));

    const excessIssues = validateDisbursementTable(
      [{ id: '1', itemName: 'بند', description: '', useQuantity: true, quantity: 1, unitPrice: 1000 }],
      { currency: 'IQD', discountAmount: 5000 }
    );
    assert.ok(excessIssues.some((i) => i.code === 'DISCOUNT_EXCEEDS_TOTAL'));
  });

  it('blocks approving an empty table', () => {
    const issues = validateDisbursementTable([createEmptyRow()], { currency: 'IQD' }, { requireNonEmpty: true });
    assert.ok(issues.some((i) => i.code === 'EMPTY_TABLE'));
  });

  it('handles row add below, duplicate, reorder, clear, and delete cleanly', () => {
    const r1 = { id: '1', itemName: 'First', description: 'A', useQuantity: true, quantity: 1, unitPrice: 100 };
    const r2 = { id: '2', itemName: 'Second', description: 'B', useQuantity: true, quantity: 2, unitPrice: 200 };

    const inserted = insertRowBelow([r1, r2], 0);
    assert.equal(inserted.length, 3);
    assert.equal(inserted[0].id, '1');
    assert.equal(inserted[2].id, '2');

    const cloned = cloneRow([r1, r2], 0);
    assert.equal(cloned.length, 3);
    assert.equal(cloned[1].itemName, 'First');
    assert.notEqual(cloned[1].id, cloned[0].id);

    const moved = moveRow([r1, r2], 0, 1);
    assert.equal(moved[0].id, '2');
    assert.equal(moved[1].id, '1');

    const cleared = clearRow([r1, r2], 0);
    assert.equal(cleared[0].itemName, '');
    assert.equal(cleared[0].unitPrice, '');
    assert.equal(cleared[0].id, '1');

    const deleted = deleteRow([r1, r2], 0);
    assert.equal(deleted.length, 1);
    assert.equal(deleted[0].id, '2');
  });
});

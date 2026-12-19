import test from 'node:test';
import assert from 'node:assert/strict';
import {
  amountToArabicWords,
  amountToEnglishWords,
  calculateClientFinancialSummary,
  canAccessFinancialModule,
  canApproveFinancial,
  canApproveLegalDocument,
  canRequestDisbursement,
  computeReceiptBalances,
  formatDocumentSequence,
  interpolateDocumentTemplate,
  sanitizeRichHtml,
} from './documents';

test('amountToArabicWords converts IQD and USD amounts accurately', () => {
  assert.equal(amountToArabicWords(0, 'IQD'), 'صفر دينار عراقي لا غير');
  assert.equal(amountToArabicWords(1500000, 'IQD'), 'مليون وخمسمائة ألف دينار عراقي لا غير');
  assert.equal(amountToArabicWords(250, 'USD'), 'مائتان وخمسون دولار أمريكي لا غير');
  assert.equal(amountToArabicWords(1200.5, 'USD'), 'ألف ومائتان دولار أمريكي وخمسون سنت لا غير');
});

test('amountToEnglishWords converts IQD and USD amounts accurately', () => {
  assert.equal(amountToEnglishWords(1500000, 'IQD'), 'One Million Five Hundred Thousand Iraqi Dinars Only');
  assert.equal(amountToEnglishWords(250.75, 'USD'), 'Two Hundred Fifty US Dollars and Seventy-Five Cents Only');
});

test('interpolateDocumentTemplate replaces provided vars and detects unresolved placeholders', () => {
  const tpl = 'السيد {{client_name}} بموجب العقد رقم {{document_number}} بتاريخ {{document_date}}';
  const res1 = interpolateDocumentTemplate(tpl, {
    client_name: 'شركة الرافدين',
    document_number: 'LH-CON-2026-00001',
  });
  assert.equal(res1.rendered, 'السيد شركة الرافدين بموجب العقد رقم LH-CON-2026-00001 بتاريخ {{document_date}}');
  assert.deepEqual(res1.unresolved, ['document_date']);

  const res2 = interpolateDocumentTemplate(tpl, {
    client_name: 'شركة الرافدين',
    document_number: 'LH-CON-2026-00001',
    document_date: '2026-12-18',
  });
  assert.deepEqual(res2.unresolved, []);
  assert.equal(res2.rendered, 'السيد شركة الرافدين بموجب العقد رقم LH-CON-2026-00001 بتاريخ 2026-12-18');
});

test('sanitizeRichHtml strips script tags, event handlers, and unsafe tags while keeping formatting', () => {
  const dirty =
    '<p dir="rtl" onclick="alert(1)"><strong>بند أول</strong></p><script>evil()</script><table><tr><td>1</td></tr></table><iframe src="https://evil.com"></iframe>';
  const clean = sanitizeRichHtml(dirty);
  assert.ok(!clean.includes('<script'));
  assert.ok(!clean.includes('onclick'));
  assert.ok(!clean.includes('<iframe'));
  assert.ok(clean.includes('<p dir="rtl"><strong>بند أول</strong></p>'));
  assert.ok(clean.includes('<table><tr><td>1</td></tr></table>'));
});

test('calculateClientFinancialSummary separates firm fees from client funds and government disbursements', () => {
  const summary = calculateClientFinancialSummary([
    { id: '1', transaction_type: 'fee_agreed', amount: 5_000_000, status: 'approved' },
    { id: '2', transaction_type: 'fee_receipt', amount: 2_000_000, status: 'issued' },
    { id: '3', transaction_type: 'client_fund_received', amount: 1_000_000, status: 'issued' },
    { id: '4', transaction_type: 'disbursement_paid', amount: 350_000, status: 'paid' },
    // Cancelled receipts must never affect balances
    { id: '5', transaction_type: 'fee_receipt', amount: 3_000_000, status: 'cancelled' },
  ]);

  assert.equal(summary.totalAgreedFees, 5_000_000);
  assert.equal(summary.totalFeeReceipts, 2_000_000);
  assert.equal(summary.remainingFirmFeesDue, 3_000_000);
  assert.equal(summary.totalClientFundsReceived, 1_000_000);
  assert.equal(summary.totalActualDisbursed, 350_000);
  assert.equal(summary.clientFundsBalance, 650_000); // Held for client, NOT mixed with firm revenue
  assert.equal(summary.netTotalOutstandingFromClient, 3_000_000);
});

test('computeReceiptBalances calculates partial payment remaining balance accurately', () => {
  const partial = computeReceiptBalances(5_000_000, 1_500_000, 1_000_000);
  assert.equal(partial.previousBalance, 3_500_000);
  assert.equal(partial.remainingBalance, 2_500_000);
  assert.equal(partial.isPartial, true);

  const settled = computeReceiptBalances(5_000_000, 2_500_000, 2_500_000);
  assert.equal(settled.remainingBalance, 0);
  assert.equal(settled.isPartial, false);
});

test('formatDocumentSequence produces consistent padded LH references', () => {
  assert.equal(formatDocumentSequence('REC', 2026, 1), 'LH-REC-2026-00001');
  assert.equal(formatDocumentSequence('DIS', 2026, 42), 'LH-DIS-2026-00042');
  assert.equal(formatDocumentSequence('CON', 2026, 123), 'LH-CON-2026-00123');
});

test('RBAC permission helpers enforce role boundaries strictly', () => {
  assert.equal(canAccessFinancialModule('ACCOUNTANT'), true);
  assert.equal(canAccessFinancialModule('DIRECTOR'), true);
  assert.equal(canAccessFinancialModule('SUPER_ADMIN'), true);
  assert.equal(canAccessFinancialModule('LAWYER'), false);
  assert.equal(canAccessFinancialModule('EDITOR'), false);

  assert.equal(canRequestDisbursement('LAWYER'), true);
  assert.equal(canApproveFinancial('ACCOUNTANT'), false);
  assert.equal(canApproveFinancial('DIRECTOR'), true);
  assert.equal(canApproveFinancial('SUPER_ADMIN'), true);

  assert.equal(canApproveLegalDocument('LAWYER'), false);
  assert.equal(canApproveLegalDocument('DIRECTOR'), true);
});

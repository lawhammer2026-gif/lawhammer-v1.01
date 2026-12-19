import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canApproveOrRejectDisbursement,
  canCreateNonClientDisbursement,
  canViewFinancialReports,
  computeAccountingSummary,
  computeNextDueDate,
  evaluateRecurringDueStatus,
  paginateBlocksByHeight,
  resolveAccountingBucket,
  sanitizeSpreadsheetCell,
} from './accounting';

test('resolveAccountingBucket keeps client and case expenses strictly separated from firm operating', () => {
  assert.equal(resolveAccountingBucket('office'), 'firm_operating');
  assert.equal(resolveAccountingBucket('company'), 'firm_operating');
  assert.equal(resolveAccountingBucket('client'), 'client_billable');
  assert.equal(resolveAccountingBucket('case'), 'client_billable');
});

test('computeAccountingSummary excludes non-paid statuses and separates firm vs client funds and fixed vs variable', () => {
  const summary = computeAccountingSummary(
    [
      { id: '1', voucher_number: 'LH-DIS-2026-00001', disbursement_date: '2026-03-05', expense_category_code: 'office', expense_nature: 'fixed', cost_center_name: 'Office', beneficiary_name: 'Landlord', amount: 1500000, currency: 'IQD', status: 'paid' },
      { id: '2', voucher_number: 'LH-DIS-2026-00002', disbursement_date: '2026-03-10', expense_category_code: 'company', expense_nature: 'variable', cost_center_name: 'IT', beneficiary_name: 'Vendor', amount: 400000, currency: 'IQD', status: 'paid' },
      { id: '3', voucher_number: 'LH-DIS-2026-00003', disbursement_date: '2026-03-12', expense_category_code: 'client', expense_nature: 'variable', cost_center_name: 'Client Ops', beneficiary_name: 'Court', amount: 250000, currency: 'IQD', status: 'paid', client_id: 'c1' },
      { id: '4', voucher_number: 'LH-DIS-2026-00004', disbursement_date: '2026-03-15', expense_category_code: 'case', expense_nature: 'variable', cost_center_name: 'Litigation', beneficiary_name: 'Expert', amount: 500000, currency: 'IQD', status: 'rejected', client_id: 'c1' },
      { id: '5', voucher_number: 'LH-DIS-2026-00005', disbursement_date: '2026-03-16', expense_category_code: 'office', expense_nature: 'fixed', cost_center_name: 'Office', beneficiary_name: 'ISP', amount: 100000, currency: 'IQD', status: 'pending_approval' },
      { id: '6', voucher_number: 'LH-DIS-2026-00006', disbursement_date: '2026-03-18', expense_category_code: 'office', expense_nature: 'fixed', cost_center_name: 'Office', beneficiary_name: 'Reversed', amount: 300000, currency: 'IQD', status: 'reversed' },
      { id: '7', voucher_number: 'LH-DIS-2026-00007', disbursement_date: '2026-03-19', expense_category_code: 'company', expense_nature: 'fixed', cost_center_name: 'HQ', beneficiary_name: 'USD Sub', amount: 200, currency: 'USD', status: 'paid' },
    ],
    'IQD'
  );

  assert.equal(summary.paidCount, 3);
  assert.equal(summary.totalFirmOperatingPaid, 1900000);
  assert.equal(summary.totalClientBillablePaid, 250000);
  assert.equal(summary.totalPaidAll, 2150000);
  assert.equal(summary.totalFixedPaid, 1500000);
  assert.equal(summary.totalVariablePaid, 650000);
  assert.equal(summary.pendingApprovalCount, 1);
  assert.equal(summary.pendingApprovalAmount, 100000);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.cancelledOrReversedCount, 1);
});

test('computeNextDueDate calculates monthly, quarterly, yearly, and custom intervals', () => {
  assert.equal(computeNextDueDate('2026-01-15', 'monthly'), '2026-02-15');
  assert.equal(computeNextDueDate('2026-01-15', 'quarterly'), '2026-04-15');
  assert.equal(computeNextDueDate('2026-01-15', 'yearly'), '2027-01-15');
  assert.equal(computeNextDueDate('2026-01-01', 'custom_days', 14), '2026-01-15');
});

test('evaluateRecurringDueStatus flags overdue, due_soon, and upcoming dates accurately', () => {
  assert.equal(evaluateRecurringDueStatus('2026-12-10', 7, '2026-12-18').state, 'overdue');
  assert.equal(evaluateRecurringDueStatus('2026-12-22', 7, '2026-12-18').state, 'due_soon');
  assert.equal(evaluateRecurringDueStatus('2027-01-20', 7, '2026-12-18').state, 'upcoming');
});

test('sanitizeSpreadsheetCell neutralizes CSV/Excel formula injection', () => {
  assert.equal(sanitizeSpreadsheetCell('=CMD|calc'), "'=CMD|calc");
  assert.equal(sanitizeSpreadsheetCell('+123'), "'+123");
  assert.equal(sanitizeSpreadsheetCell('-100'), "'-100");
  assert.equal(sanitizeSpreadsheetCell('@SUM(A1:A2)'), "'@SUM(A1:A2)");
  assert.equal(sanitizeSpreadsheetCell(150000), 150000);
  assert.equal(sanitizeSpreadsheetCell('إيجار المكتب'), 'إيجار المكتب');
});

test('paginateBlocksByHeight splits overflowing content into multiple pages and protects signatures', () => {
  const res = paginateBlocksByHeight([200, 220, 240, 210], 500, 600, 140);
  assert.equal(res.pages.length, 2);
  assert.deepEqual(res.pages[0], [0, 1]);
  assert.deepEqual(res.pages[1], [2, 3]);
  assert.equal(res.signatureOnOwnPage, false);

  const overflowSig = paginateBlocksByHeight([440], 500, 600, 140);
  assert.equal(overflowSig.pages.length, 2);
  assert.equal(overflowSig.signatureOnOwnPage, true);
});

test('accounting RBAC helpers strictly separate roles', () => {
  assert.equal(canCreateNonClientDisbursement('ACCOUNTANT'), true);
  assert.equal(canCreateNonClientDisbursement('LAWYER'), false);
  assert.equal(canCreateNonClientDisbursement('EDITOR'), false);
  assert.equal(canApproveOrRejectDisbursement('DIRECTOR'), true);
  assert.equal(canApproveOrRejectDisbursement('ACCOUNTANT'), false);
  assert.equal(canViewFinancialReports('ACCOUNTANT'), true);
  assert.equal(canViewFinancialReports('ADMIN'), false);
  assert.equal(canViewFinancialReports('EDITOR'), false);
});

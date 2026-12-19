import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  canApproveVoucher,
  canCancelOrReverseVoucher,
  canCreateVoucher,
  canEditVoucher,
  canMarkPaymentVoucherPaid,
  isValidVoucherTransition,
  isVoucherLocked,
  resolveVoucherTotals,
} from './vouchers';

describe('Financial Vouchers Generator — Pure Domain Logic', () => {
  it('resolves a single direct amount cleanly without requiring line items', () => {
    const res = resolveVoucherTotals({
      currency: 'IQD',
      useLineItems: false,
      directAmount: '250,000',
    });
    assert.equal(res.ok, true);
    assert.equal(res.amount, 250000);
    assert.equal(res.amountMinor, '250000');
    assert.equal(res.computedTable, null);
  });

  it('rejects zero, negative, and malformed direct amounts', () => {
    assert.equal(resolveVoucherTotals({ currency: 'IQD', useLineItems: false, directAmount: 0 }).ok, false);
    assert.equal(resolveVoucherTotals({ currency: 'IQD', useLineItems: false, directAmount: -5000 }).ok, false);
    assert.equal(resolveVoucherTotals({ currency: 'USD', useLineItems: false, directAmount: 'abc' }).ok, false);
  });

  it('computes multi-item voucher totals exactly using BigInt with discount and charges', () => {
    const res = resolveVoucherTotals({
      currency: 'USD',
      useLineItems: true,
      directAmount: 0,
      lineItems: [
        { id: '1', itemName: 'Drafting Contract', description: 'Commercial SPA', useQuantity: true, quantity: 1, unitPrice: '1000.10' },
        { id: '2', itemName: 'Filing Fees', description: 'Court submission', useQuantity: true, quantity: 2, unitPrice: '150.20' },
      ],
      discountAmount: '0.50',
      additionalCharges: '25.00',
    });
    assert.equal(res.ok, true);
    // 1000.10 + 300.40 = 1300.50 - 0.50 + 25.00 = 1325.00
    assert.equal(res.subtotal, 1300.5);
    assert.equal(res.amount, 1325);
    assert.equal(res.amountMinor, '132500');
  });

  it('blocks empty line-item tables when useLineItems is true', () => {
    const res = resolveVoucherTotals({
      currency: 'IQD',
      useLineItems: true,
      directAmount: 0,
      lineItems: [{ id: '1', itemName: '', description: '', useQuantity: true, quantity: 1, unitPrice: '' }],
    });
    assert.equal(res.ok, false);
  });

  it('enforces strict workflow transitions and locks approved/issued/paid/cancelled vouchers', () => {
    assert.equal(isVoucherLocked('draft'), false);
    assert.equal(isVoucherLocked('pending_approval'), false);
    assert.equal(isVoucherLocked('approved'), true);
    assert.equal(isVoucherLocked('issued'), true);
    assert.equal(isVoucherLocked('paid'), true);
    assert.equal(isVoucherLocked('cancelled'), true);
    assert.equal(isVoucherLocked('reversed'), true);

    assert.equal(isValidVoucherTransition('payment', 'draft', 'pending_approval'), true);
    assert.equal(isValidVoucherTransition('payment', 'approved', 'paid'), true);
    assert.equal(isValidVoucherTransition('receipt', 'draft', 'paid'), false);
    assert.equal(isValidVoucherTransition('receipt', 'cancelled', 'issued'), false);
    assert.equal(isValidVoucherTransition('payment', 'paid', 'reversed'), true);
    assert.equal(isValidVoucherTransition('payment', 'paid', 'draft'), false);
  });

  it('enforces role boundaries accurately across SUPER_ADMIN, DIRECTOR, ACCOUNTANT, ADMIN, LAWYER, EDITOR', () => {
    assert.equal(canApproveVoucher('SUPER_ADMIN'), true);
    assert.equal(canApproveVoucher('DIRECTOR'), true);
    assert.equal(canApproveVoucher('ACCOUNTANT'), false);
    assert.equal(canApproveVoucher('LAWYER'), false);

    assert.equal(canMarkPaymentVoucherPaid('ACCOUNTANT'), true);
    assert.equal(canMarkPaymentVoucherPaid('DIRECTOR'), true);
    assert.equal(canMarkPaymentVoucherPaid('ADMIN'), false);
    assert.equal(canMarkPaymentVoucherPaid('LAWYER'), false);

    assert.equal(canCancelOrReverseVoucher('DIRECTOR'), true);
    assert.equal(canCancelOrReverseVoucher('ACCOUNTANT'), false);

    assert.equal(canCreateVoucher('LAWYER', 'receipt'), true);
    assert.equal(canCreateVoucher('EDITOR', 'payment'), false);

    assert.equal(canEditVoucher('ACCOUNTANT', 'draft'), true);
    assert.equal(canEditVoucher('SUPER_ADMIN', 'issued'), false);
  });
});

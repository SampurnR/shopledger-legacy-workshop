const test = require('node:test');
const assert = require('node:assert/strict');

const pricing = require('../lib/pricing');
const invoice = require('../lib/invoice');
const reports = require('../lib/reports');

test('Invoice GST and total match the order ledger for HSN-priced items', function () {
  const items = [{ id: 1, name: 'Rice', hsn: '1006', price: 100, qty: 1 }];
  const ledger = pricing.computeTotals(items, '');
  const billedOrder = { id: 1, date: '2026-01-01', items, subtotal: ledger.subtotal,
    discount: ledger.discount, tax: ledger.tax, total: ledger.total };
  const printed = invoice.computeInvoiceFigures(billedOrder);

  assert.equal(ledger.tax, 5);
  assert.equal(ledger.total, 105);
  assert.equal(printed.rows[0].gstPercent, 5);
  assert.equal(printed.tax, ledger.tax);
  assert.equal(printed.total, ledger.total);
});

test('Invoice coupon, GST, and total match the order ledger', function () {
  const items = [{ id: 1, name: 'Rice', hsn: '1006', price: 1000, qty: 1 }];
  const ledger = pricing.computeTotals(items, 'WELCOME');
  const printed = invoice.computeInvoiceFigures({ items, coupon: 'WELCOME', total: ledger.total, tax: ledger.tax });

  assert.equal(ledger.discount, 50);
  assert.equal(ledger.total, 997.5);
  assert.equal(printed.discount, ledger.discount);
  assert.equal(printed.tax, ledger.tax);
  assert.equal(printed.total, ledger.total);
});

test('Reconciliation reports a match when invoice figures match stored order figures', function () {
  const items = [{ id: 1, name: 'Rice', hsn: '1006', price: 100, qty: 1 }];
  const ledger = pricing.computeTotals(items, '');
  const db = { orders: [{ id: 7, date: '2026-01-01', customer: 'A', items,
    subtotal: ledger.subtotal, discount: ledger.discount, tax: ledger.tax, total: ledger.total }] };
  const result = reports.getGstReconciliation(db);

  assert.equal(result.totalChecked, 1);
  assert.equal(result.mismatchCount, 0);
  assert.equal(result.totalDelta, 0);
  assert.equal(result.rows[0].invoiceTax, ledger.tax);
  assert.equal(result.rows[0].invoiceTotal, ledger.total);
  assert.equal(result.rows[0].delta, 0);
  assert.equal(result.rows[0].matched, true);
});

'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var pricing = require('../lib/pricing');
var tax = require('../lib/tax');
var invoice = require('../lib/invoice');
var reports = require('../lib/reports');

function makeOrder(overrides) {
  var order = {
    id: 42,
    date: '01/04/2022',
    customer: 'In-memory customer',
    paymentMode: 'cash',
    status: 'completed',
    coupon: 'SAVE10',
    items: [
      { id: 1, sku: 'RICE-1', name: 'Rice', hsn: '1006', price: 500, qty: 1 },
      { id: 2, sku: 'TEA-1', name: 'Tea', hsn: '0902', price: 500, qty: 1 }
    ],
    subtotal: 1000,
    discount: 100,
    tax: 103.5,
    total: 1003.5
  };
  Object.keys(overrides || {}).forEach(function (key) { order[key] = overrides[key]; });
  return order;
}

test('CURRENT BEHAVIOUR: order pricing applies HSN GST to post-discount line values', function () {
  var order = makeOrder();
  var totals = pricing.computeTotals(order.items, order.coupon);

  assert.equal(totals.subtotal, 1000);
  assert.equal(totals.discount, 100);
  assert.equal(totals.tax, 103.5);
  assert.equal(totals.cgst, 51.75);
  assert.equal(totals.sgst, 51.75);
  assert.equal(totals.total, order.total);
  assert.deepEqual(totals.lines.map(function (line) { return line.gstPercent; }), [5, 18]);
});

test('invoice figures match order pricing for HSN GST and coupon discounts', function () {
  var order = makeOrder();
  var figures = invoice.computeInvoiceFigures(order);
  var billed = pricing.computeTotals(order.items, order.coupon);

  assert.equal(figures.subtotal, billed.subtotal);
  assert.equal(figures.discount, billed.discount);
  assert.equal(figures.tax, billed.tax);
  assert.equal(figures.cgst, billed.cgst);
  assert.equal(figures.sgst, billed.sgst);
  assert.equal(figures.total, billed.total);
  assert.deepEqual(figures.rows.map(function (line) { return line.gstPercent; }), [5, 18]);
});

test('invoice uses pricing GST rate semantics for an explicit decimal gstRate', function () {
  var item = { name: 'Rice', price: 100, qty: 1, gstRate: 0.05 };

  assert.equal(tax.getRateForItem(item), 0.05);
  assert.equal(invoice.computeInvoiceFigures({ items: [item], coupon: '' }).tax, 5);
});

test('GST reconciliation matches invoice figures to billed order totals', function () {
  var order = makeOrder();
  var result = reports.getGstReconciliation({ orders: [order] });

  assert.equal(result.totalChecked, 1);
  assert.equal(result.mismatchCount, 0);
  assert.equal(result.totalDelta, 0);
  assert.equal(result.rows[0].delta, 0);
  assert.equal(result.rows[0].ledgerTax, 103.5);
  assert.equal(result.rows[0].invoiceTax, 103.5);
  assert.equal(result.rows[0].invoiceTotal, order.total);
  assert.equal(result.rows[0].matched, true);
});

test('CURRENT BEHAVIOUR: GST reconciliation excludes cancelled orders', function () {
  var order = makeOrder({ status: 'cancelled' });
  var result = reports.getGstReconciliation({ orders: [order] });

  assert.equal(result.totalChecked, 0);
  assert.equal(result.mismatchCount, 0);
  assert.deepEqual(result.rows, []);
});

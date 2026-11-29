'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var invoice = require('../lib/invoice');
var pricing = require('../lib/pricing');
var reports = require('../lib/reports');

function storedOrder(overrides) {
  var order = {
    id: 41,
    date: '2026-11-29',
    customer: 'In-memory customer',
    paymentMode: 'cash',
    status: 'completed',
    items: [{ id: 7, name: 'Rice', sku: 'RICE', hsn: '1006', price: 100, qty: 2 }],
    coupon: '',
    subtotal: 200,
    discount: 0,
    tax: 10,
    total: 210
  };

  Object.keys(overrides || {}).forEach(function (key) {
    order[key] = overrides[key];
  });
  return order;
}

test('CURRENT BEHAVIOUR: invoice uses the checkout HSN slab when the stored line has no gstRate', function () {
  var order = storedOrder();
  var ledgerFigures = pricing.computeTotals(order.items, order.coupon);
  var invoiceFigures = invoice.computeInvoiceFigures(order);

  assert.equal(invoiceFigures.rows[0].gstPercent, 5);
  assert.equal(invoiceFigures.tax, ledgerFigures.tax);
  assert.equal(invoiceFigures.cgst, ledgerFigures.cgst);
  assert.equal(invoiceFigures.sgst, ledgerFigures.sgst);
  assert.equal(invoiceFigures.total, ledgerFigures.total);
});

test('CURRENT BEHAVIOUR: invoice applies the checkout coupon cap and tax calculation', function () {
  var order = storedOrder({
    items: [{ id: 8, name: 'Tea', sku: 'TEA', hsn: '0902', price: 2000, qty: 1 }],
    coupon: 'SAVE10',
    subtotal: 2000,
    discount: 150,
    tax: 333,
    total: 2183
  });
  var ledgerFigures = pricing.computeTotals(order.items, order.coupon);
  var invoiceFigures = invoice.computeInvoiceFigures(order);

  assert.equal(invoiceFigures.discount, ledgerFigures.discount);
  assert.equal(invoiceFigures.tax, ledgerFigures.tax);
  assert.equal(invoiceFigures.total, ledgerFigures.total);
});

test('CURRENT BEHAVIOUR: issue #1 order 1002 invoice matches the billed SAVE10 total and GST', function () {
  var order = storedOrder({
    id: 1002,
    customer: 'Anil Kulkarni',
    date: '2022-01-05',
    items: [{ id: 9, name: 'Groundnut oil', sku: 'OIL', hsn: '1508', price: 1020, qty: 1 }],
    coupon: 'SAVE10',
    subtotal: 1020,
    discount: 102,
    tax: 45.9,
    total: 963.9
  });
  var invoiceFigures = invoice.computeInvoiceFigures(order);

  assert.equal(invoiceFigures.rows[0].gstPercent, 5);
  assert.equal(invoiceFigures.discount, 102);
  assert.equal(invoiceFigures.tax, 45.9);
  assert.equal(invoiceFigures.total, 963.9);
});

test('CURRENT BEHAVIOUR: issue #1 order 1004 applies SAVE10 cap and groundnut oil HSN rate', function () {
  var order = storedOrder({
    id: 1004,
    customer: 'Kalyani Foods',
    date: '2022-01-30',
    items: [{ id: 10, name: 'Groundnut oil', sku: 'OIL', hsn: '1508', price: 2240, qty: 1 }],
    coupon: 'SAVE10',
    subtotal: 2240,
    discount: 150,
    tax: 104.5,
    total: 2194.5
  });
  var invoiceFigures = invoice.computeInvoiceFigures(order);

  assert.equal(invoiceFigures.rows[0].gstPercent, 5);
  assert.equal(invoiceFigures.discount, 150);
  assert.equal(invoiceFigures.tax, 104.5);
  assert.equal(invoiceFigures.total, 2194.5);
});

test('CURRENT BEHAVIOUR: GST reconciliation reports no delta for an order with matching calculations', function () {
  var order = storedOrder();
  var result = reports.getGstReconciliation({ orders: [order] });

  assert.equal(result.totalChecked, 1);
  assert.equal(result.mismatchCount, 0);
  assert.equal(result.totalDelta, 0);
  assert.equal(result.rows[0].ledgerTax, 10);
  assert.equal(result.rows[0].invoiceTax, 10);
  assert.equal(result.rows[0].delta, 0);
  assert.equal(result.rows[0].matched, true);
});

test('CURRENT BEHAVIOUR: rendered invoice shows combined GST and does not print separate CGST/SGST amounts', function () {
  var html = invoice.render(storedOrder());

  assert.match(html, /CGST \+ SGST \(Total GST\)/);
  assert.match(html, /₹10\.00/);
  assert.doesNotMatch(html, /CGST:?\s*₹18\.00/);
  assert.doesNotMatch(html, /SGST:?\s*₹18\.00/);
});

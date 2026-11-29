'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');

var pricing = require('../lib/pricing');
var invoice = require('../lib/invoice');
var reports = require('../lib/reports');

function riceOrder(overrides) {
  return Object.assign({
    id: 1001,
    date: '29/11/2026',
    customer: 'Test customer',
    paymentMode: 'cash',
    status: 'completed',
    coupon: '',
    items: [{
      id: 1,
      sku: 'GRN-001',
      name: 'Rice',
      hsn: '1006',
      price: 640,
      qty: 1
    }]
  }, overrides || {});
}

test('invoice matches the billed order total and GST breakdown', function () {
  var order = riceOrder({ coupon: 'SAVE10' });
  var billed = pricing.computeTotals(order.items, order.coupon);
  var printed = invoice.computeInvoiceFigures(order);
  var html = invoice.render(Object.assign({ total: billed.total }, order));

  assert.equal(printed.subtotal, billed.subtotal);
  assert.equal(printed.discount, billed.discount);
  assert.equal(printed.tax, billed.tax);
  assert.equal(printed.cgst, billed.cgst);
  assert.equal(printed.sgst, billed.sgst);
  assert.equal(printed.total, billed.total);
  assert.equal(printed.rows[0].gstPercent, billed.lines[0].gstPercent);
  assert.equal(printed.rows[0].lineTax, billed.lines[0].tax);
  assert.match(html, /<tr><td>CGST<\/td><td class="r">₹14\.40<\/td><\/tr>/);
  assert.match(html, /<tr><td>SGST<\/td><td class="r">₹14\.40<\/td><\/tr>/);
  assert.match(html, /Invoice Total<\/td><td class="r">₹604\.80/);
  assert.doesNotMatch(html, /Accountant Reconciliation Notice/);
});

test('invoice uses HSN GST consistently with the billed order', function () {
  var order = riceOrder();
  var billed = pricing.computeTotals(order.items, order.coupon);
  var printed = invoice.computeInvoiceFigures(order);

  assert.equal(billed.subtotal, 640);
  assert.equal(billed.tax, 32);
  assert.equal(billed.cgst, 16);
  assert.equal(billed.sgst, 16);
  assert.equal(billed.total, 672);

  assert.equal(printed.subtotal, 640);
  assert.equal(printed.rows[0].gstPercent, 5);
  assert.equal(printed.rows[0].lineTax, 32);
  assert.equal(printed.tax, 32);
  assert.equal(printed.cgst, 16);
  assert.equal(printed.sgst, 16);
  assert.equal(printed.total, 672);
});

test('invoice applies coupon discount before GST like order pricing', function () {
  var order = riceOrder({ coupon: 'SAVE10' });
  var billed = pricing.computeTotals(order.items, order.coupon);
  var printed = invoice.computeInvoiceFigures(order);

  assert.equal(billed.discount, 64);
  assert.equal(billed.tax, 28.8);
  assert.equal(billed.total, 604.8);

  assert.equal(printed.discount, 64);
  assert.equal(printed.rows[0].lineTax, 28.8);
  assert.equal(printed.tax, 28.8);
  assert.equal(printed.total, 604.8);
});

test('invoice reads a decimal gstRate consistently with order pricing', function () {
  var item = {
    id: 2,
    name: 'Rate fixture',
    hsn: 'unknown',
    gstRate: 0.05,
    price: 100,
    qty: 1
  };
  var billed = pricing.computeTotals([item], '');
  var printed = invoice.computeInvoiceFigures(riceOrder({ items: [item] }));

  assert.equal(billed.lines[0].gstPercent, 5);
  assert.equal(billed.tax, 5);
  assert.equal(printed.rows[0].gstPercent, 5);
  assert.equal(printed.rows[0].lineTax, 5);
  assert.equal(printed.tax, 5);
});

test('GST reconciliation reports matching billed and invoice figures', function () {
  var order = riceOrder({ coupon: 'SAVE10' });
  var billed = pricing.computeTotals(order.items, order.coupon);
  order.subtotal = billed.subtotal;
  order.discount = billed.discount;
  order.tax = billed.tax;
  order.total = billed.total;

  var result = reports.getGstReconciliation({ orders: [order] });

  assert.equal(result.totalChecked, 1);
  assert.equal(result.mismatchCount, 0);
  assert.equal(result.totalDelta, 0);
  assert.equal(result.rows[0].invoiceTax, 28.8);
  assert.equal(result.rows[0].ledgerTax, 28.8);
  assert.equal(result.rows[0].invoiceTotal, 604.8);
  assert.equal(result.rows[0].ledgerTotal, 604.8);
  assert.equal(result.rows[0].matched, true);
});

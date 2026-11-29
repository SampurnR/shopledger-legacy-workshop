'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var pricing = require('../lib/pricing');
var invoice = require('../lib/invoice');

function item(id, name, hsn, price, qty) {
  return { id: id, name: name, hsn: hsn, sku: 'SKU-' + id, price: price, qty: qty };
}

test('checkout subtotal sums line gross and rounds to currency precision', function () {
  assert.equal(pricing.subtotal([item(1, 'Rice', '1006', 10.105, 1), item(2, 'Tea', '0902', 2.105, 1)]), 12.21);
});

test('checkout applies the configured GST slab by HSN', function () {
  var totals = pricing.computeTotals([item(1, 'Rice', '1006', 100, 1), item(2, 'Ghee', '0405', 100, 1), item(3, 'Tea', '0902', 100, 1)], '');
  assert.deepEqual(totals.lines.map(function (line) { return line.gstPercent; }), [5, 12, 18]);
  assert.equal(totals.tax, 35);
});

test('checkout applies percentage coupon to subtotal before GST and respects cap', function () {
  var totals = pricing.computeTotals([item(1, 'Rice', '1006', 1020, 1)], 'SAVE10');
  assert.equal(totals.discount, 102);
  assert.equal(totals.tax, 45.9);
  assert.equal(totals.total, 963.9);
});

test('checkout applies SAVE10 maximum discount on large orders', function () {
  var totals = pricing.computeTotals([item(1, 'Oil', '1508', 2240, 1)], 'SAVE10');
  assert.equal(totals.discount, 150);
});

test('checkout rounds line tax and reports multiple GST slabs', function () {
  var totals = pricing.computeTotals([item(1, 'Rice', '1006', 0.1, 1), item(2, 'Butter', '0405', 0.1, 1)], '');
  assert.deepEqual(totals.lines.map(function (line) { return line.tax; }), [0.01, 0.01]);
  assert.equal(totals.tax, 0.02);
  assert.equal(totals.total, 0.22);
});

test('invoice without a coupon uses the configured rate for its HSN', function () {
  var figures = invoice.computeInvoiceFigures({ items: [item(1, 'Rice', '1006', 100, 1)], coupon: '' });
  // Updated from the incorrect CURRENT BEHAVIOUR captured before the fix.
  assert.equal(figures.rows[0].gstPercent, 5);
  assert.equal(figures.tax, 5);
});

test('invoice uses the configured coupon minimum, base, and cap', function () {
  var figures = invoice.computeInvoiceFigures({ items: [item(1, 'Oil', '1508', 2240, 1)], coupon: 'SAVE10' });
  // Updated from CURRENT BEHAVIOUR: checkout's discount base is subtotal, capped at 150.
  assert.equal(figures.discount, 150);
  assert.equal(figures.tax, 104.5);
  assert.equal(figures.total, 2194.5);
});

test('invoice and checkout use the same percentage coupon calculation', function () {
  var figures = invoice.computeInvoiceFigures({ items: [item(1, 'Rice', '1006', 100, 1)], coupon: 'WELCOME' });
  // Updated from CURRENT BEHAVIOUR: coupon is calculated on subtotal, before GST.
  assert.equal(figures.discount, 5);
  assert.equal(figures.tax, 4.75);
  assert.equal(figures.total, 99.75);
});

test('invoice currently leaves a no-coupon 18% order aligned when all lines use the fallback rate', function () {
  var figures = invoice.computeInvoiceFigures({ items: [item(1, 'Unknown HSN', '9999', 500, 1)], coupon: '' });
  assert.equal(figures.tax, 90);
  assert.equal(figures.total, 590);
});

test('invoice matches checkout for the seeded Anil order shape with SAVE10', function () {
  var items = [item(1, 'Rice', '1006', 640, 1), item(4, 'Sunflower Oil', '1512', 190, 2)];
  var checkout = pricing.computeTotals(items, 'SAVE10');
  var printed = invoice.computeInvoiceFigures({ items: items, coupon: 'SAVE10' });
  // Updated from CURRENT BEHAVIOUR: both paths now use the same figures.
  assert.equal(checkout.total, 963.9);
  assert.equal(printed.tax, 45.9);
  assert.equal(printed.discount, 102);
  assert.equal(printed.total, 963.9);
});

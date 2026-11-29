'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var pricing = require('../lib/pricing');
var invoice = require('../lib/invoice');

function item(id, name, hsn, price, qty) {
  return { id: id, name: name, hsn: hsn, sku: 'SKU-' + id, price: price, qty: qty };
}

function assertInvoiceMatchesCheckout(items, coupon) {
  var checkout = pricing.computeTotals(items, coupon);
  var printed = invoice.computeInvoiceFigures({ items: items, coupon: coupon });
  assert.equal(printed.subtotal, checkout.subtotal);
  assert.equal(printed.discount, checkout.discount);
  assert.equal(printed.tax, checkout.tax);
  assert.equal(printed.cgst, checkout.cgst);
  assert.equal(printed.sgst, checkout.sgst);
  assert.equal(printed.total, checkout.total);
  assert.deepEqual(printed.rows.map(function (row) {
    return { gstPercent: row.gstPercent, line: row.line, lineTax: row.lineTax };
  }), checkout.lines.map(function (line) {
    return { gstPercent: line.gstPercent, line: line.gross, lineTax: line.tax };
  }));
}

test('regression: Anil-style SAVE10 order keeps checkout and invoice aligned', function () {
  var items = [item(1, 'Rice', '1006', 640, 1), item(4, 'Sunflower Oil', '1512', 190, 2)];
  assertInvoiceMatchesCheckout(items, 'SAVE10');
  var figures = invoice.computeInvoiceFigures({ items: items, coupon: 'SAVE10' });
  assert.equal(figures.tax, 45.9);
  assert.equal(figures.discount, 102);
  assert.equal(figures.total, 963.9);
});

test('regression: SAVE10 discount on 2240 is capped at 150', function () {
  var items = [item(5, 'Groundnut Oil', '1508', 1120, 2)];
  assertInvoiceMatchesCheckout(items, 'SAVE10');
  assert.equal(invoice.computeInvoiceFigures({ items: items, coupon: 'SAVE10' }).discount, 150);
});

test('regression: SAVE10 below its minimum order subtotal produces no discount', function () {
  var items = [item(1, 'Rice', '1006', 100, 1)];
  assertInvoiceMatchesCheckout(items, 'SAVE10');
  assert.equal(invoice.computeInvoiceFigures({ items: items, coupon: 'SAVE10' }).discount, 0);
});

test('regression: mixed 5%, 12%, and 18% HSN slabs match checkout', function () {
  assertInvoiceMatchesCheckout([
    item(1, 'Rice', '1006', 100, 1),
    item(6, 'Ghee', '0405', 100, 1),
    item(8, 'Tea', '0902', 100, 1)
  ], '');
});

test('regression: zero-discount 18% order remains unchanged', function () {
  assertInvoiceMatchesCheckout([item(8, 'Tea', '0902', 140, 1), item(12, 'Syrup', '2106', 180, 2)], '');
});

test('regression: flat coupons, percent coupons, and line rounding match checkout', function () {
  assertInvoiceMatchesCheckout([item(7, 'Butter', '0405', 260, 1), item(8, 'Tea', '0902', 140, 1)], 'FLAT50');
  assertInvoiceMatchesCheckout([item(6, 'Ghee', '0405', 450, 2), item(9, 'Coffee', '0901', 310, 1)], 'WELCOME');
  assertInvoiceMatchesCheckout([item(1, 'Rice', '1006', 0.1, 1), item(6, 'Ghee', '0405', 0.1, 1)], '');
});

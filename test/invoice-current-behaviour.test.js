'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var pricing = require('../lib/pricing');
var invoice = require('../lib/invoice');

function line(overrides) {
  return Object.assign({ id: 1, name: 'Rice', sku: 'RICE-1', hsn: '1006', price: 100, qty: 1 }, overrides || {});
}

test('invoice uses the same HSN GST slab as order pricing', function () {
  var item = line();
  var charged = pricing.computeTotals([item], '');
  var printed = invoice.computeInvoiceFigures({ items: [item] });

  assert.equal(charged.tax, 5);
  assert.equal(charged.total, 105);
  assert.equal(printed.rows[0].gstPercent, 5);
  assert.equal(printed.tax, 5);
  assert.equal(printed.total, 105);
});

test('invoice applies WELCOME to taxable value like order pricing', function () {
  var item = line({ hsn: '1006' });
  var charged = pricing.computeTotals([item], 'WELCOME');
  var printed = invoice.computeInvoiceFigures({ items: [item], coupon: 'WELCOME' });

  assert.equal(charged.subtotal, 100);
  assert.equal(charged.discount, 5);
  assert.equal(charged.tax, 4.75);
  assert.equal(charged.total, 99.75);
  assert.equal(printed.subtotal, 100);
  assert.equal(printed.tax, 4.75);
  assert.equal(printed.discount, 5);
  assert.equal(printed.total, 99.75);
});

test('invoice line GST calculation matches order pricing for fractional rates', function () {
  var item = line({ price: 0.05, gstRate: 10.5 });
  var printed = invoice.computeInvoiceFigures({ items: [item] });

  assert.equal(printed.rows[0].gstPercent, 11);
  assert.equal(printed.rows[0].lineTax, 0.01);
  assert.equal(printed.tax, 0.01);
  assert.equal(printed.total, 0.06);
});

test('invoice renderer does not flag a correctly reconciled order total', function () {
  var html = invoice.render({
    id: 7,
    date: '2026-11-28',
    items: [line()],
    subtotal: 100,
    discount: 0,
    tax: 5,
    total: 105
  });

  assert.doesNotMatch(html, /Invoice computed total/);
  assert.match(html, /₹105\.00/);
});


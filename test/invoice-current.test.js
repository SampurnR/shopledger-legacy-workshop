'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var pricing = require('../lib/pricing');
var invoice = require('../lib/invoice');

function orderLine(overrides) {
  return Object.assign({
    id: 1,
    name: 'Rice',
    sku: 'RICE-1',
    hsn: '1006',
    price: 100,
    qty: 1
  }, overrides || {});
}

function recordedOrder(overrides) {
  return Object.assign({
    id: 1,
    date: '2026-11-29',
    items: [orderLine()],
    coupon: '',
    subtotal: 100,
    discount: 0,
    tax: 5,
    total: 105
  }, overrides || {});
}

test('invoice figures match the billed HSN and discounted GST totals', function () {
  var lines = [orderLine()];
  var billed = pricing.computeTotals(lines, 'WELCOME');
  var invoiceFigures = invoice.computeInvoiceFigures(recordedOrder({
    items: lines,
    coupon: 'WELCOME',
    subtotal: billed.subtotal,
    discount: billed.discount,
    tax: billed.tax,
    total: billed.total
  }));

  assert.equal(invoiceFigures.tax, billed.tax);
  assert.equal(invoiceFigures.total, billed.total);
});

test('invoice discount and total match order pricing', function () {
  var lines = [orderLine({ price: 1000 })];
  var billed = pricing.computeTotals(lines, 'WELCOME');
  var invoiceFigures = invoice.computeInvoiceFigures(recordedOrder({
    items: lines,
    coupon: 'WELCOME',
    subtotal: billed.subtotal,
    discount: billed.discount,
    tax: billed.tax,
    total: billed.total
  }));

  assert.deepEqual(
    { discount: billed.discount, tax: billed.tax, total: billed.total },
    { discount: 50, tax: 47.5, total: 997.5 }
  );
  assert.deepEqual(
    { discount: invoiceFigures.discount, tax: invoiceFigures.tax, total: invoiceFigures.total },
    { discount: billed.discount, tax: billed.tax, total: billed.total }
  );
});

test('invoice CGST and SGST match order pricing', function () {
  var lines = [orderLine({ price: 1000 })];
  var billed = pricing.computeTotals(lines, 'WELCOME');
  var invoiceFigures = invoice.computeInvoiceFigures(recordedOrder({
    items: lines,
    coupon: 'WELCOME',
    subtotal: billed.subtotal,
    discount: billed.discount,
    tax: billed.tax,
    total: billed.total
  }));

  assert.equal(billed.cgst, 23.75);
  assert.equal(billed.sgst, 23.75);
  assert.equal(invoiceFigures.cgst, billed.cgst);
  assert.equal(invoiceFigures.sgst, billed.sgst);
});

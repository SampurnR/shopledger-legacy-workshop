'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var invoice = require('../lib/invoice');
var pricing = require('../lib/pricing');

function orderWith(items, fields) {
  return Object.assign({
    id: 1001,
    date: '2026-11-29',
    customer: 'Test Customer',
    paymentMode: 'cash',
    status: 'completed',
    coupon: '',
    items: items
  }, fields || {});
}

function billedOrder(items, coupon) {
  var billed = pricing.computeTotals(items, coupon || '');
  return orderWith(items, {
    coupon: coupon || '',
    subtotal: billed.subtotal,
    discount: billed.discount,
    tax: billed.tax,
    total: billed.total
  });
}

test('invoice matches the billed HSN rate, GST and total', function () {
  var items = [{
    id: 1,
    sku: 'RICE-1',
    name: 'Rice',
    hsn: '1006',
    price: 100,
    qty: 1
  }];
  var order = billedOrder(items);
  var figures = invoice.computeInvoiceFigures(order);
  var html = invoice.render(order);

  assert.equal(figures.rows[0].gstPercent, 5);
  assert.equal(figures.rows[0].lineTax, 5);
  assert.equal(figures.tax, order.tax);
  assert.equal(figures.cgst, 2.5);
  assert.equal(figures.sgst, 2.5);
  assert.equal(figures.total, order.total);
  assert.match(html, /Invoice Total<\/td><td class="r">₹105\.00/);
  assert.doesNotMatch(html, /Accountant Reconciliation Notice/);
});

test('invoice uses the billed coupon discount and post-discount GST', function () {
  var items = [{
    id: 2,
    sku: 'RICE-2',
    name: 'Rice sack',
    hsn: '1006',
    price: 500,
    qty: 1
  }];
  var order = billedOrder(items, 'SAVE10');
  var figures = invoice.computeInvoiceFigures(order);
  var html = invoice.render(order);

  assert.equal(order.discount, 50);
  assert.equal(order.tax, 22.5);
  assert.equal(order.total, 472.5);
  assert.equal(figures.rows[0].lineTax, 22.5);
  assert.equal(figures.discount, order.discount);
  assert.equal(figures.tax, order.tax);
  assert.equal(figures.total, order.total);
  assert.match(html, /Coupon Discount \(SAVE10\)<\/td><td class="r" style="color:#16a34a">-₹50\.00/);
  assert.match(html, /Invoice Total<\/td><td class="r">₹472\.50/);
  assert.doesNotMatch(html, /Accountant Reconciliation Notice/);
});

test('invoice displays CGST and SGST as separate billed tax amounts', function () {
  var order = billedOrder([{
    name: 'Rice',
    hsn: '1006',
    price: 100,
    qty: 1
  }]);
  var html = invoice.render(order);

  assert.match(html, /<td>CGST<\/td><td class="r">₹2\.50<\/td>/);
  assert.match(html, /<td>SGST<\/td><td class="r">₹2\.50<\/td>/);
  assert.doesNotMatch(html, /CGST \+ SGST \(Total GST\)/);
});

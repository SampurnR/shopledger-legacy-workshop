'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');

var pricing = require('../lib/pricing');
var invoice = require('../lib/invoice');

// These fixtures mirror order-line data assembled by routes/orders.js. They
// stay in memory and deliberately do not load or write data/db.json.
function makeOrder(items, coupon) {
  var totals = pricing.computeTotals(items, coupon || '');
  return {
    id: 9001,
    date: '2026-12-05',
    customer: 'In-memory characterization customer',
    paymentMode: 'cash',
    status: 'completed',
    items: items,
    coupon: coupon || '',
    subtotal: totals.subtotal,
    discount: totals.discount,
    tax: totals.tax,
    total: totals.total
  };
}

test('invoice uses the HSN slab used to calculate the billed order', function () {
  var order = makeOrder([
    { id: 1, sku: 'RICE-1', name: 'Rice', hsn: '1006', price: 100, qty: 1 }
  ]);

  var billed = pricing.computeTotals(order.items, order.coupon);
  var invoiceFigures = invoice.computeInvoiceFigures(order);

  assert.deepEqual(
    { tax: billed.tax, cgst: billed.cgst, sgst: billed.sgst, total: billed.total },
    { tax: 5, cgst: 2.5, sgst: 2.5, total: 105 }
  );
  assert.deepEqual(
    {
      gstPercent: invoiceFigures.rows[0].gstPercent,
      tax: invoiceFigures.tax,
      cgst: invoiceFigures.cgst,
      sgst: invoiceFigures.sgst,
      total: invoiceFigures.total
    },
    { gstPercent: 5, tax: billed.tax, cgst: billed.cgst, sgst: billed.sgst, total: billed.total }
  );
});

test('invoice percentage coupon discount and GST match the billed order', function () {
  var order = makeOrder([
    { id: 2, sku: 'MISC-1', name: 'General goods', hsn: '9999', price: 1000, qty: 1 }
  ], 'SAVE10');

  var billed = pricing.computeTotals(order.items, order.coupon);
  var invoiceFigures = invoice.computeInvoiceFigures(order);

  assert.deepEqual(
    { discount: billed.discount, tax: billed.tax, cgst: billed.cgst, sgst: billed.sgst, total: billed.total },
    { discount: 100, tax: 162, cgst: 81, sgst: 81, total: 1062 }
  );
  assert.deepEqual(
    {
      discount: invoiceFigures.discount,
      tax: invoiceFigures.tax,
      cgst: invoiceFigures.cgst,
      sgst: invoiceFigures.sgst,
      total: invoiceFigures.total
    },
    { discount: billed.discount, tax: billed.tax, cgst: billed.cgst, sgst: billed.sgst, total: billed.total }
  );
});

test('invoice flat coupon reduces the taxable amount before GST, matching the billed order', function () {
  var order = makeOrder([
    { id: 3, sku: 'MISC-2', name: 'General goods', hsn: '9999', price: 1000, qty: 1 }
  ], 'FLAT50');

  var billed = pricing.computeTotals(order.items, order.coupon);
  var invoiceFigures = invoice.computeInvoiceFigures(order);

  assert.deepEqual(
    { discount: billed.discount, tax: billed.tax, total: billed.total },
    { discount: 50, tax: 171, total: 1121 }
  );
  assert.deepEqual(
    { discount: invoiceFigures.discount, tax: invoiceFigures.tax, total: invoiceFigures.total },
    { discount: billed.discount, tax: billed.tax, total: billed.total }
  );
});

test('rendered invoice matches the billed total and has no reconciliation warning', function () {
  var order = makeOrder([
    { id: 4, sku: 'RICE-2', name: 'Rice', hsn: '1006', price: 100, qty: 1 }
  ]);

  var html = invoice.render(order);

  assert.match(html, /Invoice Total<\/td><td class="r">₹105\.00/);
  assert.doesNotMatch(html, /differs from Order Ledger recorded total/);
  assert.match(html, /<td>CGST<\/td><td class="r">₹2\.50/);
  assert.match(html, /<td>SGST<\/td><td class="r">₹2\.50/);
});

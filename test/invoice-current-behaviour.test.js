'use strict';

var assert = require('node:assert/strict');
var test = require('node:test');

var invoice = require('../lib/invoice');
var pricing = require('../lib/pricing');
var reports = require('../lib/reports');

function orderFixture() {
  var items = [{
    id: 1,
    name: 'Rice',
    sku: 'RICE-1',
    hsn: '1006',
    price: 100,
    qty: 1
  }];
  var totals = pricing.computeTotals(items, 'WELCOME');

  return {
    id: 1001,
    date: '2026-11-29',
    customer: 'Test Customer',
    coupon: 'WELCOME',
    items: items,
    subtotal: totals.subtotal,
    discount: totals.discount,
    tax: totals.tax,
    total: totals.total
  };
}

test('CURRENT BEHAVIOUR: order pricing applies the HSN slab and discounts subtotal before GST', function () {
  var order = orderFixture();
  var totals = pricing.computeTotals(order.items, order.coupon);

  assert.deepEqual({
    subtotal: totals.subtotal,
    discount: totals.discount,
    taxable: totals.taxable,
    tax: totals.tax,
    total: totals.total,
    cgst: totals.cgst,
    sgst: totals.sgst
  }, {
    subtotal: 100,
    discount: 5,
    taxable: 95,
    tax: 4.75,
    total: 99.75,
    cgst: 2.38,
    sgst: 2.37
  });
});

test('invoice figures use the HSN rate and the order discount calculation', function () {
  var order = orderFixture();
  var figures = invoice.computeInvoiceFigures(order);

  assert.deepEqual({
    subtotal: figures.subtotal,
    discount: figures.discount,
    tax: figures.tax,
    cgst: figures.cgst,
    sgst: figures.sgst,
    total: figures.total,
    rowGstPercent: figures.rows[0].gstPercent,
    rowTax: figures.rows[0].lineTax,
    rowGross: figures.rows[0].line
  }, {
    subtotal: 100,
    discount: 5,
    tax: 4.75,
    cgst: 2.38,
    sgst: 2.37,
    total: 99.75,
    rowGstPercent: 5,
    rowTax: 4.75,
    rowGross: 100
  });

  assert.equal(order.total, 99.75);
});

test('invoice figures match the amount and GST used to bill the order', function () {
  var order = orderFixture();
  var orderTotals = pricing.computeTotals(order.items, order.coupon);
  var invoiceFigures = invoice.computeInvoiceFigures(order);

  assert.deepEqual({
    subtotal: invoiceFigures.subtotal,
    discount: invoiceFigures.discount,
    tax: invoiceFigures.tax,
    cgst: invoiceFigures.cgst,
    sgst: invoiceFigures.sgst,
    total: invoiceFigures.total,
    rowGstPercent: invoiceFigures.rows[0].gstPercent,
    rowTax: invoiceFigures.rows[0].lineTax
  }, {
    subtotal: orderTotals.subtotal,
    discount: orderTotals.discount,
    tax: orderTotals.tax,
    cgst: orderTotals.cgst,
    sgst: orderTotals.sgst,
    total: orderTotals.total,
    rowGstPercent: orderTotals.lines[0].gstPercent,
    rowTax: orderTotals.lines[0].tax
  });
});

test('GST reconciliation reports billed and invoice figures as matched', function () {
  var order = orderFixture();
  var reconciliation = reports.getGstReconciliation({ orders: [order] });

  assert.deepEqual(reconciliation, {
    totalChecked: 1,
    mismatchCount: 0,
    totalDelta: 0,
    rows: [{
      orderId: 1001,
      date: '2026-11-29',
      customer: 'Test Customer',
      coupon: 'WELCOME',
      ledgerSubtotal: 100,
      ledgerDiscount: 5,
      ledgerTax: 4.75,
      ledgerTotal: 99.75,
      invoiceDiscount: 5,
      invoiceTax: 4.75,
      invoiceTotal: 99.75,
      delta: 0,
      matched: true
    }]
  });
});

test('rendered invoice shows the billed total without a ledger mismatch notice', function () {
  var html = invoice.render(orderFixture());

  assert.match(html, /<td>Invoice Total<\/td><td class="r">₹99\.75<\/td>/);
  assert.doesNotMatch(html, /Accountant Reconciliation Notice/);
  assert.match(html, /<td class="r">5%<\/td><td class="r">₹4\.75<\/td>/);
});

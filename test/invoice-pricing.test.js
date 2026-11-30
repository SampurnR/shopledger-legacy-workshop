'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');

var pricing = require('../lib/pricing');
var invoice = require('../lib/invoice');

// These fixtures stay in memory. Do not import lib/store or access data/db.json.
var order = {
  id: 1001,
  date: '30/11/2026',
  customer: 'In-memory customer',
  paymentMode: 'cash',
  status: 'completed',
  coupon: 'SAVE10',
  subtotal: 600,
  discount: 60,
  tax: 27,
  total: 567,
  items: [
    { id: 1, name: 'Rice', sku: 'RICE-1', hsn: '1006', price: 600, qty: 1 }
  ]
};

test('CURRENT BEHAVIOUR: checkout applies coupon before HSN GST and splits GST equally', function () {
  var totals = pricing.computeTotals(order.items, order.coupon);

  assert.deepEqual({
    subtotal: totals.subtotal,
    discount: totals.discount,
    taxable: totals.taxable,
    tax: totals.tax,
    cgst: totals.cgst,
    sgst: totals.sgst,
    total: totals.total,
    line: totals.lines[0]
  }, {
    subtotal: 600,
    discount: 60,
    taxable: 540,
    tax: 27,
    cgst: 13.5,
    sgst: 13.5,
    total: 567,
    line: {
      id: 1,
      name: 'Rice',
      hsn: '1006',
      gstPercent: 5,
      gross: 600,
      discount: 60,
      taxable: 540,
      tax: 27,
      net: 567
    }
  });
});

test('invoice matches the stored billed total and HSN GST breakdown', function () {
  var figures = invoice.computeInvoiceFigures(order);

  assert.deepEqual({
    subtotal: figures.subtotal,
    discount: figures.discount,
    tax: figures.tax,
    cgst: figures.cgst,
    sgst: figures.sgst,
    total: figures.total,
    gstPercent: figures.rows[0].gstPercent,
    rowTax: figures.rows[0].lineTax
  }, {
    subtotal: 600,
    discount: 60,
    tax: 27,
    cgst: 13.5,
    sgst: 13.5,
    total: 567,
    gstPercent: 5,
    rowTax: 27
  });
});

test('invoice uses checkout coupon calculation when stored totals are absent', function () {
  var orderWithoutTotals = {
    coupon: order.coupon,
    items: order.items
  };
  var figures = invoice.computeInvoiceFigures(orderWithoutTotals);

  assert.equal(figures.discount, 60);
  assert.equal(figures.tax, 27);
  assert.equal(figures.total, 567);
});

test('CURRENT BEHAVIOUR: invoice uses explicit gstRate as a percentage', function () {
  var explicitRateOrder = {
    coupon: '',
    items: [{ name: 'Rice', price: 600, qty: 1, hsn: '1006', gstRate: 5 }]
  };

  var figures = invoice.computeInvoiceFigures(explicitRateOrder);

  assert.equal(figures.rows[0].gstPercent, 5);
  assert.equal(figures.tax, 30);
  assert.equal(figures.total, 630);
});

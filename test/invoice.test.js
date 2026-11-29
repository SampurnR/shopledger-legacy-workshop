var test = require('node:test');
var assert = require('node:assert/strict');

var invoice = require('../lib/invoice');
var pricing = require('../lib/pricing');
var tax = require('../lib/tax');
var reports = require('../lib/reports');

test('CURRENT BEHAVIOUR: pricing applies the HSN slab to discounted taxable value', function () {
  var items = [
    { id: 1, name: 'Rice', hsn: '1006', price: 100, qty: 2 }
  ];

  var figures = pricing.computeTotals(items, 'WELCOME');

  assert.deepEqual(figures, {
    subtotal: 200,
    discount: 10,
    taxable: 190,
    tax: 9.5,
    cgst: 4.75,
    sgst: 4.75,
    total: 199.5,
    lines: [{
      id: 1,
      name: 'Rice',
      hsn: '1006',
      gstPercent: 5,
      gross: 200,
      discount: 10,
      taxable: 190,
      tax: 9.5,
      net: 199.5
    }]
  });
});

test('invoice figures match the POS amount billed and its HSN-based GST breakdown', function () {
  var items = [
    { id: 1, name: 'Rice', hsn: '1006', price: 200, qty: 1 }
  ];
  var order = {
    items: items,
    coupon: 'WELCOME',
    subtotal: 200,
    discount: 10,
    tax: 9.5,
    total: 199.5
  };

  var pos = pricing.computeTotals(items, 'WELCOME');
  var figures = invoice.computeInvoiceFigures(order);

  assert.equal(figures.subtotal, pos.subtotal);
  assert.equal(figures.discount, pos.discount);
  assert.equal(figures.tax, pos.tax);
  assert.equal(figures.cgst, pos.cgst);
  assert.equal(figures.sgst, pos.sgst);
  assert.equal(figures.total, order.total);
  assert.equal(figures.rows[0].gstPercent, pos.lines[0].gstPercent);
  assert.equal(figures.rows[0].lineTax, pos.lines[0].tax);
});

test('invoice uses the HSN slab stored on order lines', function () {
  var order = {
    id: 1001,
    items: [{ name: 'Rice', hsn: '1006', price: 100, qty: 2 }],
    coupon: '',
    total: 210
  };

  var figures = invoice.computeInvoiceFigures(order);

  assert.equal(figures.subtotal, 200);
  assert.equal(figures.tax, 10);
  assert.equal(figures.total, 210);
  assert.equal(figures.rows[0].gstPercent, 5);
  assert.equal(figures.rows[0].lineTax, 10);
});

test('invoice applies percentage coupon to subtotal before tax, matching POS pricing', function () {
  var order = {
    items: [{ name: 'Rice', hsn: '1006', price: 200, qty: 1 }],
    coupon: 'WELCOME',
    total: 200
  };

  var pos = pricing.computeTotals(order.items, order.coupon);
  var figures = invoice.computeInvoiceFigures(order);

  assert.equal(pos.discount, 10);
  assert.equal(pos.tax, 9.5);
  assert.equal(pos.total, 199.5);
  assert.equal(figures.discount, 10);
  assert.equal(figures.tax, 9.5);
  assert.equal(figures.total, 199.5);
});

test('invoice enforces coupon minimum subtotal, matching POS pricing', function () {
  var order = {
    items: [{ name: 'Small item', price: 10, qty: 1, gstRate: 5 }],
    coupon: 'FLAT50'
  };
  var figures = invoice.computeInvoiceFigures(order);
  var pos = pricing.computeTotals(order.items, order.coupon);

  assert.equal(figures.subtotal, 10);
  assert.equal(figures.discount, pos.discount);
  assert.equal(figures.total, pos.total);
  assert.equal(figures.discount, 0);
  assert.equal(figures.total, 10.5);
});

test('GST reconciliation matches stored ledger figures when invoice uses POS pricing', function () {
  var db = {
    orders: [{
      id: 7,
      date: '2026-11-29',
      customer: 'In-memory customer',
      items: [{ name: 'Rice', hsn: '1006', price: 200, qty: 1 }],
      coupon: 'WELCOME',
      subtotal: 200,
      discount: 10,
      tax: 9.5,
      total: 199.5
    }]
  };

  var result = reports.getGstReconciliation(db);

  assert.equal(result.totalChecked, 1);
  assert.equal(result.mismatchCount, 0);
  assert.equal(result.totalDelta, 0);
  assert.deepEqual(result.rows[0], {
    orderId: 7,
    date: '2026-11-29',
    customer: 'In-memory customer',
    coupon: 'WELCOME',
    ledgerSubtotal: 200,
    ledgerDiscount: 10,
    ledgerTax: 9.5,
    ledgerTotal: 199.5,
    invoiceDiscount: 10,
    invoiceTax: 9.5,
    invoiceTotal: 199.5,
    delta: 0,
    matched: true
  });
});

test('CURRENT BEHAVIOUR: tax resolver accepts decimal or percentage gstRate values', function () {
  assert.equal(tax.getRateForItem({ gstRate: 0.05 }), 0.05);
  assert.equal(tax.getRateForItem({ gstRate: 5 }), 0.05);
  assert.equal(tax.getRateForItem({ hsn: '1006' }), 0.05);
});

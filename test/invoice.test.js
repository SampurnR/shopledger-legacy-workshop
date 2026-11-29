var assert = require('node:assert/strict');
var test = require('node:test');

var invoice = require('../lib/invoice');
var orders = require('../lib/orders');
var pricing = require('../lib/pricing');

function createBilledOrder(items, coupon) {
  var totals = pricing.computeTotals(items, coupon);
  var db = {
    nextOrderId: 1001,
    orders: []
  };

  var order = orders.add(db, {
    items: items,
    coupon: coupon || '',
    subtotal: totals.subtotal,
    discount: totals.discount,
    tax: totals.tax,
    total: totals.total
  });

  return { order: order, totals: totals };
}

test('invoice matches billed GST for an HSN line without a stored gstRate', function () {
  var items = [{
    id: 1,
    sku: 'RICE-1',
    name: 'Rice',
    hsn: '1006',
    price: 100,
    qty: 2
  }];
  var billed = createBilledOrder(items, '');
  var figures = invoice.computeInvoiceFigures(billed.order);

  assert.equal(billed.totals.tax, 10);
  assert.equal(billed.totals.cgst, 5);
  assert.equal(billed.totals.sgst, 5);
  assert.equal(billed.totals.total, 210);

  assert.equal(figures.rows[0].gstPercent, 5);
  assert.equal(figures.rows[0].lineTax, 10);
  assert.equal(figures.tax, billed.totals.tax);
  assert.equal(figures.cgst, billed.totals.cgst);
  assert.equal(figures.sgst, billed.totals.sgst);
  assert.equal(figures.total, billed.totals.total);
  assert.doesNotMatch(invoice.render(billed.order), /Accountant Reconciliation Notice/);
});

test('invoice matches billed discount and GST for a capped SAVE10 order', function () {
  var items = [{
    id: 2,
    sku: 'TEA-1',
    name: 'Tea',
    hsn: '0902',
    price: 2000,
    qty: 1
  }];
  var billed = createBilledOrder(items, 'SAVE10');
  var figures = invoice.computeInvoiceFigures(billed.order);

  assert.equal(billed.totals.subtotal, 2000);
  assert.equal(billed.totals.discount, 150);
  assert.equal(billed.totals.tax, 333);
  assert.equal(billed.totals.total, 2183);

  assert.equal(figures.subtotal, 2000);
  assert.equal(figures.discount, billed.totals.discount);
  assert.equal(figures.tax, billed.totals.tax);
  assert.equal(figures.cgst, billed.totals.cgst);
  assert.equal(figures.sgst, billed.totals.sgst);
  assert.equal(figures.total, billed.totals.total);
  assert.equal(figures.rows[0].lineTax, 333);
  assert.doesNotMatch(invoice.render(billed.order), /Accountant Reconciliation Notice/);
});

test('invoice keeps the recorded total and flags a recalculated total mismatch', function () {
  var items = [{
    id: 3,
    sku: 'RICE-2',
    name: 'Rice',
    hsn: '1006',
    price: 100,
    qty: 2
  }];
  var billed = createBilledOrder(items, '');
  billed.order.total = 209.5;

  var figures = invoice.computeInvoiceFigures(billed.order);

  assert.equal(figures.total, 209.5);
  assert.equal(figures.calculatedTotal, 210);
  assert.match(invoice.render(billed.order), /Invoice computed total \(₹210\.00\) differs from Order Ledger recorded total \(₹209\.50\) by \+₹0\.50/);
});

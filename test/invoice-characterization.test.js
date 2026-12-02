var test = require('node:test');
var assert = require('node:assert/strict');

var pricing = require('../lib/pricing');
var orders = require('../lib/orders');
var invoice = require('../lib/invoice');
var reports = require('../lib/reports');

function billedOrder(items, coupon) {
  var totals = pricing.computeTotals(items, coupon);
  var db = { nextOrderId: 1001, orders: [] };
  return orders.add(db, {
    date: '02/12/2026',
    items: items,
    coupon: coupon,
    subtotal: totals.subtotal,
    discount: totals.discount,
    tax: totals.tax,
    total: totals.total
  });
}

function mixedSlabItems() {
  return [
    { id: 1, sku: 'RICE', name: 'Rice', hsn: '1006', price: 500, qty: 2 },
    { id: 2, sku: 'GHEE', name: 'Ghee', hsn: '0405', price: 1000, qty: 1 }
  ];
}

test('printed invoice matches checkout for mixed GST slabs and a capped coupon', function () {
  var order = billedOrder(mixedSlabItems(), 'SAVE10');
  var figures = invoice.computeInvoiceFigures(order);
  var html = invoice.render(order);

  assert.deepEqual([figures.total, figures.tax, figures.discount], [order.total, order.tax, order.discount]);
  assert.deepEqual([figures.cgst, figures.sgst], [78.63, 78.62]);
  assert.match(html, /<td class="r">5%<\/td><td class="r">₹46\.25<\/td>/);
  assert.match(html, /<td class="r">12%<\/td><td class="r">₹111\.00<\/td>/);
  assert.match(html, /Invoice Total<\/td><td class="r">₹2007\.25<\/td>/);
  assert.doesNotMatch(html, /Accountant Reconciliation Notice/);
});

test('checkout caps SAVE10, apportions the discount, and splits GST to the cent', function () {
  var totals = pricing.computeTotals(mixedSlabItems(), 'SAVE10');

  assert.equal(totals.subtotal, 2000);
  assert.equal(totals.discount, 150);
  assert.equal(totals.taxable, 1850);
  assert.deepEqual(totals.lines.map(function (line) {
    return [line.gstPercent, line.discount, line.taxable, line.tax, line.net];
  }), [[5, 75, 925, 46.25, 971.25], [12, 75, 925, 111, 1036]]);
  assert.equal(totals.tax, 157.25);
  assert.equal(totals.cgst, 78.63);
  assert.equal(totals.sgst, 78.62);
  assert.equal(totals.total, 2007.25);
});

test('invoice warns when its total differs from a historical ledger record', function () {
  var order = billedOrder(mixedSlabItems(), 'SAVE10');
  order.total = 2124;

  assert.match(invoice.render(order), /Invoice computed total \(₹2007\.25\) differs from Order Ledger recorded total \(₹2124\.00\) by -₹116\.75/);
});

test('invoice and checkout interpret a fractional saved GST rate the same way', function () {
  var order = billedOrder([{ price: 100, qty: 1, gstRate: 0.05 }], '');
  var figures = invoice.computeInvoiceFigures(order);

  assert.equal(order.total, 105);
  assert.equal(order.tax, 5);
  assert.equal(figures.rows[0].gstPercent, 5);
  assert.equal(figures.tax, 5);
  assert.equal(figures.cgst, 2.5);
  assert.equal(figures.sgst, 2.5);
  assert.equal(figures.total, 105);
});

test('invoice and checkout ignore an inactive coupon', function () {
  var order = billedOrder([{ price: 1000, qty: 1, gstRate: 18 }], '');
  // Simulate a historical order that still carries a now-inactive coupon code.
  order.coupon = 'DIWALI20';

  assert.equal(pricing.discount(1000, order.coupon), 0);
  assert.equal(invoice.computeInvoiceFigures(order).discount, 0);
});

test('reconciliation summarizes invoice differences and skips cancelled orders', function () {
  var mismatch = billedOrder(mixedSlabItems(), 'SAVE10');
  mismatch.total = 2124;
  mismatch.tax = 360;
  var match = billedOrder([{ price: 100, qty: 1, gstRate: 18 }], '');
  match.id = 1002;
  var cancelled = Object.assign({}, mismatch, { id: 1003, status: 'cancelled' });
  var result = reports.getGstReconciliation({ orders: [mismatch, match, cancelled] });

  assert.equal(result.totalChecked, 2);
  assert.equal(result.mismatchCount, 1);
  assert.equal(result.totalDelta, 116.75);
  assert.deepEqual(result.rows.map(function (row) {
    return [row.orderId, row.ledgerTax, row.invoiceTax, row.delta, row.matched];
  }), [[1001, 360, 157.25, -116.75, false], [1002, 18, 18, 0, true]]);
  assert.doesNotMatch(invoice.render(match), /Accountant Reconciliation Notice/);
});

test('CURRENT BEHAVIOUR: reconciliation flags a tax-only mismatch but the invoice shows no warning', function () {
  var order = billedOrder([{ price: 100, qty: 1, gstRate: 18 }], '');
  // Represent an existing record whose total agrees but whose GST differs.
  order.tax = 17;
  var result = reports.getGstReconciliation({ orders: [order] });

  assert.equal(result.mismatchCount, 1);
  assert.equal(result.totalDelta, 0);
  assert.equal(result.rows[0].ledgerTax, 17);
  assert.equal(result.rows[0].invoiceTax, 18);
  assert.equal(result.rows[0].matched, false);
  assert.doesNotMatch(invoice.render(order), /Accountant Reconciliation Notice/);
});

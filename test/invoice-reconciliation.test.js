var assert = require('node:assert/strict');
var test = require('node:test');

var db = require('../data/db.json');
var invoice = require('../lib/invoice');
var reports = require('../lib/reports');

test('invoice figures use HSN GST rates for HSN-only order lines', function () {
  var order = db.orders.filter(function (entry) {
    return entry.id === 1001;
  })[0];

  var figures = invoice.computeInvoiceFigures(order);

  assert.equal(figures.rows[0].gstPercent, 18);
  assert.equal(figures.rows[1].gstPercent, 5);
  assert.equal(figures.tax, order.tax);
  assert.equal(figures.total, order.total);
});

test('invoice figures apply coupon discounts before GST', function () {
  var order = db.orders.filter(function (entry) {
    return entry.id === 1002;
  })[0];

  var figures = invoice.computeInvoiceFigures(order);

  assert.equal(order.discount, 102);
  assert.equal(figures.discount, order.discount);
  assert.equal(figures.tax, order.tax);
  assert.equal(figures.total, order.total);
});

test('GST reconciliation matches invoice figures with stored ledger totals', function () {
  var reconciliation = reports.getGstReconciliation(db);
  var matchedOrder = reconciliation.rows.filter(function (entry) {
    return entry.orderId === 1008;
  })[0];

  assert.equal(reconciliation.totalChecked, 8);
  assert.equal(reconciliation.mismatchCount, 0);
  assert.equal(reconciliation.totalDelta, 0);
  assert.equal(matchedOrder.matched, true);
  assert.equal(matchedOrder.delta, 0);
});

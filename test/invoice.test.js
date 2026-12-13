var assert = require('assert');
var config = require('../config');
var invoice = require('../lib/invoice');
var pricing = require('../lib/pricing');
var db = require('../data/db.json');

var order = db.orders.filter(function (item) {
  return item.id === 1001;
})[0];

assert.ok(order, 'fixture order #1001 exists');

var checkout = pricing.computeTotals(order.items, order.coupon);
var invoiceFigures = invoice.computeInvoiceFigures(order);

assert.strictEqual(checkout.subtotal, 610);
assert.strictEqual(checkout.tax, 66.9);
assert.strictEqual(checkout.total, 676.9);
assert.strictEqual(invoiceFigures.tax, checkout.tax);
assert.strictEqual(invoiceFigures.total, checkout.total);
assert.deepStrictEqual(invoiceFigures.rows.map(function (row) {
  return row.gstPercent;
}), [18, 5]);

db.orders.forEach(function (savedOrder) {
  var orderTotals = pricing.computeTotals(savedOrder.items, savedOrder.coupon);
  var invoiceTotals = invoice.computeInvoiceFigures(savedOrder);

  ['subtotal', 'discount', 'tax', 'total'].forEach(function (field) {
    assert.strictEqual(
      orderTotals[field],
      savedOrder[field],
      'checkout ' + field + ' matches saved order #' + savedOrder.id
    );
    assert.strictEqual(
      invoiceTotals[field],
      orderTotals[field],
      'invoice ' + field + ' matches checkout for order #' + savedOrder.id
    );
  });
});

Object.keys(config.tax.hsnSlabs).forEach(function (hsn) {
  var result = invoice.computeInvoiceFigures({
    items: [{ hsn: hsn, price: 100, qty: 1 }],
    coupon: ''
  });

  assert.strictEqual(
    result.rows[0].gstPercent,
    config.tax.hsnSlabs[hsn],
    'invoice uses the configured GST rate for HSN ' + hsn
  );
});

console.log('Invoice HSN GST and all saved order checkout totals match.');

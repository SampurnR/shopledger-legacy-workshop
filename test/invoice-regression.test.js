// Run with: node --test
// Synthetic equivalent of the rice + SAVE10 reproduction; no database or server.
var test = require('node:test');
var assert = require('node:assert/strict');
var pricing = require('../lib/pricing');
var orders = require('../lib/orders');
var invoice = require('../lib/invoice');

test('invoice total and GST breakdown match the rice bill with SAVE10', function () {
  var items = [{
    id: 1, sku: 'TEST-RICE', name: 'Test rice', hsn: '1006', price: 640, qty: 1
  }];
  var billed = pricing.computeTotals(items, 'SAVE10');
  var order = orders.add({ nextOrderId: 1, orders: [] }, {
    date: '01/04/2026', items: items, coupon: 'SAVE10',
    subtotal: billed.subtotal, discount: billed.discount,
    tax: billed.tax, total: billed.total
  });
  var actual = invoice.computeInvoiceFigures(order);

  assert.deepEqual({
    subtotal: actual.subtotal, discount: actual.discount, tax: actual.tax,
    cgst: actual.cgst, sgst: actual.sgst, total: actual.total
  }, {
    subtotal: 640, discount: 64, tax: 28.8, cgst: 14.4, sgst: 14.4, total: 604.8
  });
  assert.equal(actual.total, order.total);
  assert.equal(actual.tax, order.tax);
  assert.equal(actual.rows[0].gstPercent, 5);
  assert.equal(actual.rows[0].lineTax, 28.8);

  var html = invoice.render(order);
  assert.match(html, /<td class="r">5%<\/td>/);
  assert.match(html, /CGST \+ SGST \(Total GST\)<\/td><td class="r">₹28\.80/);
  assert.match(html, /Invoice Total<\/td><td class="r">₹604\.80/);
  assert.doesNotMatch(html, /Accountant Reconciliation Notice:/);
});

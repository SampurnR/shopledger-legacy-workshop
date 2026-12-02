var test = require('node:test');
var assert = require('node:assert/strict');

var invoice = require('../lib/invoice');
var pricing = require('../lib/pricing');

function item(name, hsn, price, qty, gstRate) {
  return { name: name, sku: name.toUpperCase().replace(/ /g, '-'), hsn: hsn, price: price, qty: qty, gstRate: gstRate };
}

var orders = [
  {
    id: '1001', coupon: '',
    items: [item('Rice', '1006', 100, 2, 5), item('Ghee', '0405', 200, 1, 12)],
    expected: { subtotal: 400, discount: 0, tax: 34, cgst: 17, sgst: 17, total: 434 }
  },
  {
    id: '1002', coupon: 'SAVE10',
    items: [item('Rice', '1006', 600, 1, 5)],
    expected: { subtotal: 600, discount: 60, tax: 27, cgst: 13.5, sgst: 13.5, total: 567 }
  },
  {
    id: '1004', coupon: 'SAVE10',
    items: [item('Rice', '1006', 1000, 1, 5), item('Ghee', '0405', 1240, 1, 12)],
    expected: { subtotal: 2240, discount: 150, tax: 185.49, cgst: 92.75, sgst: 92.74, total: 2275.49 }
  },
  {
    id: '1008', coupon: '',
    items: [item('Tea', '0902', 1000, 1, 18)],
    expected: { subtotal: 1000, discount: 0, tax: 180, cgst: 90, sgst: 90, total: 1180 }
  }
];

orders.forEach(function (order) {
  test('CURRENT BEHAVIOUR: invoice figures for order #' + order.id, function () {
    var actual = invoice.computeInvoiceFigures(order);
    var pricingTotals = pricing.computeTotals(order.items, order.coupon);

    assert.deepEqual({
      subtotal: actual.subtotal,
      discount: actual.discount,
      tax: actual.tax,
      cgst: actual.cgst,
      sgst: actual.sgst,
      total: actual.total
    }, order.expected);

    if (order.id === '1001') {
      assert.equal(pricingTotals.total, 434);
      assert.equal(pricingTotals.tax, 34);
    } else if (order.id === '1002') {
      assert.equal(pricingTotals.total, 567);
      assert.equal(pricingTotals.discount, 60);
      assert.equal(pricingTotals.tax, 27);
    } else if (order.id === '1004') {
      assert.equal(pricingTotals.total, 2275.49);
      assert.equal(pricingTotals.discount, 150);
      assert.equal(pricingTotals.tax, 185.49);
    } else {
      assert.equal(pricingTotals.total, 1180);
      assert.equal(pricingTotals.tax, 180);
    }
  });
});

test('Invoice figures match checkout pricing for mixed slabs and coupon orders', function () {
  orders.forEach(function (order) {
    var actual = invoice.computeInvoiceFigures(order);
    var checkout = pricing.computeTotals(order.items, order.coupon);

    assert.deepEqual({
      subtotal: actual.subtotal,
      discount: actual.discount,
      tax: actual.tax,
      cgst: actual.cgst,
      sgst: actual.sgst,
      total: actual.total
    }, {
      subtotal: checkout.subtotal,
      discount: checkout.discount,
      tax: checkout.tax,
      cgst: checkout.cgst,
      sgst: checkout.sgst,
      total: checkout.total
    }, 'order #' + order.id + ' invoice totals should match checkout');

    assert.deepEqual(actual.rows.map(function (row) { return row.gstPercent; }),
      checkout.lines.map(function (line) { return line.gstPercent; }),
      'order #' + order.id + ' invoice should use checkout GST slabs');
    assert.deepEqual(actual.rows.map(function (row) { return row.lineTax; }),
      checkout.lines.map(function (line) { return line.tax; }),
      'order #' + order.id + ' invoice line GST should use post-discount taxable amounts');
  });
});

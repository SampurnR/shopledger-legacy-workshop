var assert = require('assert');
var pricing = require('../lib/pricing');
var invoice = require('../lib/invoice');

var cases = [
  {
    name: 'uses the HSN slab for an item without a saved gstRate',
    order: {
      id: 1,
      coupon: '',
      items: [{ id: 1, name: 'Rice', sku: 'RICE', hsn: '1006', price: 640, qty: 1 }]
    }
  },
  {
    name: 'matches pricing for mixed HSN rates and a capped coupon',
    order: {
      id: 2,
      coupon: 'SAVE10',
      items: [
        { id: 1, name: 'Rice', sku: 'RICE', hsn: '1006', price: 640, qty: 1 },
        { id: 2, name: 'Ghee', sku: 'GHEE', hsn: '0405', price: 450, qty: 1 }
      ]
    }
  },
  {
    name: 'matches pricing for flat coupon discount allocation',
    order: {
      id: 3,
      coupon: 'FLAT50',
      items: [
        { id: 1, name: 'Dal', sku: 'DAL', hsn: '0713', price: 165, qty: 2 },
        { id: 2, name: 'Tea', sku: 'TEA', hsn: '0902', price: 140, qty: 1 }
      ]
    }
  }
];

cases.forEach(function (testCase) {
  var expected = pricing.computeTotals(testCase.order.items, testCase.order.coupon);
  var actual = invoice.computeInvoiceFigures(testCase.order);

  assert.strictEqual(actual.subtotal, expected.subtotal, testCase.name + ': subtotal');
  assert.strictEqual(actual.discount, expected.discount, testCase.name + ': discount');
  assert.strictEqual(actual.tax, expected.tax, testCase.name + ': GST');
  assert.strictEqual(actual.cgst, expected.cgst, testCase.name + ': CGST');
  assert.strictEqual(actual.sgst, expected.sgst, testCase.name + ': SGST');
  assert.strictEqual(actual.total, expected.total, testCase.name + ': total');
  assert.strictEqual(actual.rows.length, expected.lines.length, testCase.name + ': lines');

  expected.lines.forEach(function (line, index) {
    assert.strictEqual(actual.rows[index].gstPercent, line.gstPercent, testCase.name + ': HSN rate');
    assert.strictEqual(actual.rows[index].discount, line.discount, testCase.name + ': line discount');
    assert.strictEqual(actual.rows[index].taxable, line.taxable, testCase.name + ': taxable amount');
    assert.strictEqual(actual.rows[index].lineTax, line.tax, testCase.name + ': line GST');
    assert.strictEqual(actual.rows[index].net, line.net, testCase.name + ': line total');
  });
});

var priced = pricing.computeTotals(cases[1].order.items, cases[1].order.coupon);
var savedOrder = Object.assign({}, cases[1].order, {
  subtotal: priced.subtotal,
  discount: priced.discount,
  tax: priced.tax,
  total: priced.total
});
var rendered = invoice.render(savedOrder);
assert.ok(!rendered.includes('Accountant Reconciliation Notice'), 'consistent invoice should not show a mismatch warning');
assert.ok(rendered.includes('GST %'), 'invoice should show GST rate');
assert.ok(rendered.includes('Taxable'), 'invoice should show discounted taxable value');

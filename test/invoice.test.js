var test = require('node:test');
var assert = require('node:assert/strict');
var invoice = require('../lib/invoice');
var pricing = require('../lib/pricing');

// Scenario models, not copies loaded from data/db.json. An undefined gstRate
// represents HSN-only stored lines. Both calculations now resolve the HSN slab.
// Expected figures are literal snapshots of checkout billing.
var cases = [
  {
    name: '#1001 HSN-only mixed GST uses 5% and 12% slabs',
    order: {
      id: 1001,
      coupon: '',
      items: [
        { id: 1, name: 'Rice', price: 640, qty: 1, hsn: '1006', gstRate: undefined },
        { id: 2, name: 'Ghee', price: 500, qty: 1, hsn: '0405', gstRate: undefined }
      ]
    },
    expectedInvoice: {
      subtotal: 1140, discount: 0, tax: 92,
      cgst: 46, sgst: 46, total: 1232,
      rows: [
        { name: 'Rice', sku: '-', hsn: '1006', qty: 1, price: 640,
          gstPercent: 5, line: 640, lineTax: 32 },
        { name: 'Ghee', sku: '-', hsn: '0405', qty: 1, price: 500,
          gstPercent: 12, line: 500, lineTax: 60 }
      ]
    },
    expectedPricing: {
      subtotal: 1140, discount: 0, tax: 92, cgst: 46, sgst: 46,
      total: 1232, gstPercent: [5, 12], lineTax: [32, 60]
    },
    matches: true
  },
  {
    name: '#1002 SAVE10 discounts before calculating GST',
    order: {
      id: 1002,
      coupon: 'SAVE10',
      items: [
        { id: 1, name: 'Rice', price: 640, qty: 1, hsn: '1006', gstRate: undefined },
        { id: 2, name: 'Ghee', price: 500, qty: 1, hsn: '0405', gstRate: undefined }
      ]
    },
    expectedInvoice: {
      subtotal: 1140, discount: 114, tax: 82.8,
      cgst: 41.4, sgst: 41.4, total: 1108.8,
      rows: [
        { name: 'Rice', sku: '-', hsn: '1006', qty: 1, price: 640,
          gstPercent: 5, line: 640, lineTax: 28.8 },
        { name: 'Ghee', sku: '-', hsn: '0405', qty: 1, price: 500,
          gstPercent: 12, line: 500, lineTax: 54 }
      ]
    },
    expectedPricing: {
      subtotal: 1140, discount: 114, tax: 82.8, cgst: 41.4, sgst: 41.4,
      total: 1108.8, gstPercent: [5, 12], lineTax: [28.8, 54]
    },
    matches: true
  },
  {
    name: '#1004 SAVE10 applies the 150 cap on 2240 before GST',
    order: {
      id: 1004,
      coupon: 'SAVE10',
      items: [
        { id: 1, name: 'Rice', price: 640, qty: 2, hsn: '1006', gstRate: undefined },
        { id: 2, name: 'Ghee', price: 480, qty: 2, hsn: '0405', gstRate: undefined }
      ]
    },
    expectedInvoice: {
      subtotal: 2240, discount: 150, tax: 167.2,
      cgst: 83.6, sgst: 83.6, total: 2257.2,
      rows: [
        { name: 'Rice', sku: '-', hsn: '1006', qty: 2, price: 640,
          gstPercent: 5, line: 1280, lineTax: 59.71 },
        { name: 'Ghee', sku: '-', hsn: '0405', qty: 2, price: 480,
          gstPercent: 12, line: 960, lineTax: 107.49 }
      ]
    },
    expectedPricing: {
      subtotal: 2240, discount: 150, tax: 167.2, cgst: 83.6, sgst: 83.6,
      total: 2257.2, gstPercent: [5, 12], lineTax: [59.71, 107.49]
    },
    matches: true
  },
  {
    name: 'CURRENT BEHAVIOUR: #1008 all 18% without coupon matches pricing',
    order: {
      id: 1008,
      coupon: '',
      items: [
        { id: 1, name: 'Tea', price: 240, qty: 2, hsn: '0902', gstRate: undefined },
        { id: 2, name: 'Coffee', price: 300, qty: 1, hsn: '0901', gstRate: undefined }
      ]
    },
    expectedInvoice: {
      subtotal: 780, discount: 0, tax: 140.4,
      cgst: 70.2, sgst: 70.2, total: 920.4,
      rows: [
        { name: 'Tea', sku: '-', hsn: '0902', qty: 2, price: 240,
          gstPercent: 18, line: 480, lineTax: 86.4 },
        { name: 'Coffee', sku: '-', hsn: '0901', qty: 1, price: 300,
          gstPercent: 18, line: 300, lineTax: 54 }
      ]
    },
    expectedPricing: {
      subtotal: 780, discount: 0, tax: 140.4, cgst: 70.2, sgst: 70.2,
      total: 920.4, gstPercent: [18, 18], lineTax: [86.4, 54]
    },
    matches: true
  }
];

cases.forEach(function (scenario) {
  test(scenario.name, function () {
    // Both calculations receive the very same in-memory items and coupon.
    var actualInvoice = invoice.computeInvoiceFigures(scenario.order);
    var actualPricing = pricing.computeTotals(scenario.order.items, scenario.order.coupon);

    assert.deepStrictEqual(actualInvoice, scenario.expectedInvoice);
    assert.deepStrictEqual({
      subtotal: actualPricing.subtotal,
      discount: actualPricing.discount,
      tax: actualPricing.tax,
      cgst: actualPricing.cgst,
      sgst: actualPricing.sgst,
      total: actualPricing.total,
      gstPercent: actualPricing.lines.map(function (line) { return line.gstPercent; }),
      lineTax: actualPricing.lines.map(function (line) { return line.tax; })
    }, scenario.expectedPricing);
    assert.strictEqual(actualInvoice.total === actualPricing.total, scenario.matches);
    assert.strictEqual(actualInvoice.tax === actualPricing.tax, scenario.matches);
  });
});

test('invoice matches checkout totals and per-line GST after capped pre-tax discount', function () {
  cases.forEach(function (scenario) {
    var billed = pricing.computeTotals(scenario.order.items, scenario.order.coupon);
    var order = Object.assign({}, scenario.order, {
      subtotal: billed.subtotal,
      discount: billed.discount,
      tax: billed.tax,
      total: billed.total
    });
    var figures = invoice.computeInvoiceFigures(order);

    ['subtotal', 'discount', 'tax', 'cgst', 'sgst', 'total'].forEach(function (key) {
      assert.strictEqual(figures[key], billed[key], '#' + order.id + ' ' + key);
    });
    assert.deepStrictEqual(figures.rows.map(function (row) {
      return { gstPercent: row.gstPercent, lineTax: row.lineTax };
    }), billed.lines.map(function (line) {
      return { gstPercent: line.gstPercent, lineTax: line.tax };
    }), '#' + order.id + ' line GST');
    assert.ok(!invoice.render(order).includes('Accountant Reconciliation Notice:'),
      '#' + order.id + ' rendered invoice should match checkout');
  });
});

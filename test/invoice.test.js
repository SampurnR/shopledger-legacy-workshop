var test = require('node:test');
var assert = require('node:assert').strict;
var invoice = require('../lib/invoice');
var pricing = require('../lib/pricing');

// Synthetic fixtures only: no database or filesystem access. The #1001 model
// deliberately uses the requested 5%/12% mix, with a subtotal of Rs 610.
// Undefined gstRate models HSN-only order lines; explicit-rate controls follow.
var orders = {
  mixed: {
    id: 1001,
    coupon: '',
    items: [
      { id: 2, name: '5% staple fixture', price: 165, qty: 2, hsn: '0713', gstRate: undefined },
      { id: 7, name: '12% dairy fixture', price: 140, qty: 2, hsn: '0405', gstRate: undefined }
    ]
  },
  save10: {
    id: 1002,
    coupon: 'SAVE10',
    items: [
      { id: 1, name: 'Rice fixture', price: 640, qty: 1, hsn: '1006', gstRate: undefined },
      { id: 4, name: 'Sunflower oil fixture', price: 190, qty: 2, hsn: '1512', gstRate: undefined }
    ]
  },
  cappedSave10: {
    id: 1004,
    coupon: 'SAVE10',
    items: [
      { id: 5, name: 'Groundnut oil fixture', price: 1120, qty: 2, hsn: '1508', gstRate: undefined }
    ]
  },
  all18: {
    id: 1008,
    coupon: '',
    items: [
      { id: 8, name: 'Tea fixture', price: 140, qty: 1, hsn: '0902', gstRate: undefined },
      { id: 12, name: 'Concentrate fixture', price: 180, qty: 2, hsn: '2106', gstRate: undefined }
    ]
  }
};

function figures(result) {
  return {
    subtotal: result.subtotal,
    discount: result.discount,
    tax: result.tax,
    cgst: result.cgst,
    sgst: result.sgst,
    total: result.total
  };
}

function characterize(order, expectedInvoice, expectedRows, expectedPricing, expectedSlabs) {
  var printed = invoice.computeInvoiceFigures(order);
  var billed = pricing.computeTotals(order.items, order.coupon);

  // Fixed expectations pin current output, including discrepancies. Do not use
  // either calculator to generate the other calculator's expected figures.
  assert.deepStrictEqual(figures(printed), expectedInvoice, 'current invoice totals and GST split');
  assert.deepStrictEqual(printed.rows.map(function (row) {
    return { gstPercent: row.gstPercent, line: row.line, lineTax: row.lineTax };
  }), expectedRows, 'current invoice line GST breakdown');
  assert.deepStrictEqual(figures(billed), expectedPricing, 'checkout comparison on identical input');
  assert.deepStrictEqual(billed.lines.map(function (line) {
    return line.gstPercent;
  }), expectedSlabs, 'checkout resolves the intended fixture slabs');

  return { printed: printed, billed: billed };
}

function withGstRates(order, rates) {
  return Object.assign({}, order, {
    items: order.items.map(function (item, index) {
      return Object.assign({}, item, { gstRate: rates[index] });
    })
  });
}

test('CURRENT BEHAVIOUR: #1001 HSN-only 5%/12% items use their slabs', function () {
  var result = characterize(orders.mixed,
    { subtotal: 610, discount: 0, tax: 50.1, cgst: 25.05, sgst: 25.05, total: 660.1 },
    [
      { gstPercent: 5, line: 330, lineTax: 16.5 },
      { gstPercent: 12, line: 280, lineTax: 33.6 }
    ],
    { subtotal: 610, discount: 0, tax: 50.1, cgst: 25.05, sgst: 25.05, total: 660.1 },
    [5, 12]);

  assert.deepStrictEqual(figures(result.printed), figures(result.billed));
});

test('CURRENT BEHAVIOUR: #1002 SAVE10 discounts subtotal before GST', function () {
  var result = characterize(orders.save10,
    { subtotal: 1020, discount: 102, tax: 45.9, cgst: 22.95, sgst: 22.95, total: 963.9 },
    [
      { gstPercent: 5, line: 640, lineTax: 28.8 },
      { gstPercent: 5, line: 380, lineTax: 17.1 }
    ],
    { subtotal: 1020, discount: 102, tax: 45.9, cgst: 22.95, sgst: 22.95, total: 963.9 },
    [5, 5]);

  assert.deepStrictEqual(figures(result.printed), figures(result.billed));
});

test('CURRENT BEHAVIOUR: #1004 SAVE10 invoice respects the Rs 150 cap', function () {
  var result = characterize(orders.cappedSave10,
    { subtotal: 2240, discount: 150, tax: 104.5, cgst: 52.25, sgst: 52.25, total: 2194.5 },
    [{ gstPercent: 5, line: 2240, lineTax: 104.5 }],
    { subtotal: 2240, discount: 150, tax: 104.5, cgst: 52.25, sgst: 52.25, total: 2194.5 },
    [5]);

  assert.strictEqual(result.printed.discount, 150);
  assert.deepStrictEqual(figures(result.printed), figures(result.billed));
});

test('CURRENT BEHAVIOUR: #1008 all-18% items without a coupon agree', function () {
  var result = characterize(orders.all18,
    { subtotal: 500, discount: 0, tax: 90, cgst: 45, sgst: 45, total: 590 },
    [
      { gstPercent: 18, line: 140, lineTax: 25.2 },
      { gstPercent: 18, line: 360, lineTax: 64.8 }
    ],
    { subtotal: 500, discount: 0, tax: 90, cgst: 45, sgst: 45, total: 590 },
    [18, 18]);

  assert.deepStrictEqual(figures(result.printed), figures(result.billed));
});

test('CURRENT BEHAVIOUR: #1001 explicit gstRate 5/12 without a coupon agrees', function () {
  var order = withGstRates(orders.mixed, [5, 12]);
  var result = characterize(order,
    { subtotal: 610, discount: 0, tax: 50.1, cgst: 25.05, sgst: 25.05, total: 660.1 },
    [
      { gstPercent: 5, line: 330, lineTax: 16.5 },
      { gstPercent: 12, line: 280, lineTax: 33.6 }
    ],
    { subtotal: 610, discount: 0, tax: 50.1, cgst: 25.05, sgst: 25.05, total: 660.1 },
    [5, 12]);

  assert.deepStrictEqual(figures(result.printed), figures(result.billed));
});

test('CURRENT BEHAVIOUR: #1004 explicit gstRate 5 respects the coupon cap', function () {
  var order = withGstRates(orders.cappedSave10, [5]);
  var result = characterize(order,
    { subtotal: 2240, discount: 150, tax: 104.5, cgst: 52.25, sgst: 52.25, total: 2194.5 },
    [{ gstPercent: 5, line: 2240, lineTax: 104.5 }],
    { subtotal: 2240, discount: 150, tax: 104.5, cgst: 52.25, sgst: 52.25, total: 2194.5 },
    [5]);

  assert.strictEqual(result.printed.discount, 150);
  assert.deepStrictEqual(figures(result.printed), figures(result.billed));
});

test('invoice matches checkout totals and per-line GST after capped coupons', function () {
  var roundingOrder = {
    id: 1009,
    coupon: 'WELCOME',
    items: [
      { id: 2, name: '5% rounding fixture', price: 0.05, qty: 3, hsn: '0713', gstRate: undefined },
      { id: 7, name: '12% rounding fixture', price: 0.05, qty: 1, hsn: '0405', gstRate: undefined },
      { id: 8, name: '18% rounding fixture', price: 0.05, qty: 1, hsn: '0902', gstRate: undefined }
    ]
  };

  [orders.mixed, orders.save10, orders.cappedSave10, orders.all18,
    Object.assign({}, orders.mixed, { coupon: 'SAVE10' }), roundingOrder,
    withGstRates(orders.mixed, [5, 12]),
    withGstRates(orders.mixed, [0.05, 0.12]),
    withGstRates(orders.mixed, [0, 0])].forEach(function (order) {
    var billed = pricing.computeTotals(order.items, order.coupon);
    var placedOrder = Object.assign({}, order, figures(billed));
    var printed = invoice.computeInvoiceFigures(placedOrder);

    assert.deepStrictEqual(figures(printed), figures(billed),
      'invoice totals must match checkout for order #' + order.id);
    if (order === roundingOrder) {
      assert.deepStrictEqual(figures(printed), {
        subtotal: 0.25, discount: 0.01, tax: 0.03, cgst: 0.02, sgst: 0.01, total: 0.27
      }, 'pin coupon allocation, per-line tax rounding and the odd-cent GST split');
    }
    assert.deepStrictEqual(printed.rows.map(function (row) {
      return { gstPercent: row.gstPercent, line: row.line, lineTax: row.lineTax };
    }), billed.lines.map(function (line) {
      return { gstPercent: line.gstPercent, line: line.gross, lineTax: line.tax };
    }), 'invoice line GST must use the checkout slab and post-discount tax');

    var html = invoice.render(placedOrder);
    assert.ok(!html.includes('Accountant Reconciliation Notice'),
      'matching checkout figures must not show an invoice mismatch');
    assert.ok(html.includes('Invoice Total</td><td class="r">₹' + billed.total.toFixed(2)),
      'the printable invoice must display the checkout total');
  });
});

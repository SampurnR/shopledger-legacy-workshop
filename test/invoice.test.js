const test = require('node:test');
const assert = require('node:assert/strict');
const invoice = require('../lib/invoice');
const pricing = require('../lib/pricing');

function assertFigures(order, expectedInvoice, expectedCheckout) {
  const { rows, ...invoiceTotals } = invoice.computeInvoiceFigures(order);
  const { lines, taxable, ...checkoutTotals } = pricing.computeTotals(order.items, order.coupon);

  assert.deepEqual({
    ...invoiceTotals,
    lines: rows.map(({ gstPercent, line, lineTax }) => [gstPercent, line, lineTax])
  }, expectedInvoice, 'invoice figures');

  assert.deepEqual({
    ...checkoutTotals,
    lines: lines.map(({ gstPercent, gross, tax }) => [gstPercent, gross, tax])
  }, expectedCheckout, 'checkout figures');
}

test('CURRENT BEHAVIOUR: #1001-style invoice uses the 5% and 12% HSN slabs', () => {
  const order = {
    coupon: '',
    // Checkout-shaped lines have an HSN but no explicit gstRate.
    items: [
      { price: 640, qty: 1, hsn: '1006' },
      { price: 450, qty: 1, hsn: '0405' }
    ]
  };

  const expected = {
    subtotal: 1090, discount: 0, tax: 86, cgst: 43, sgst: 43, total: 1176,
    lines: [[5, 640, 32], [12, 450, 54]]
  };
  assertFigures(order, expected, expected);
});

test('CURRENT BEHAVIOUR: #1002-style invoice applies SAVE10 before GST', () => {
  const order = {
    coupon: 'SAVE10',
    items: [
      { price: 640, qty: 1, hsn: '1006' },
      { price: 190, qty: 2, hsn: '1512' }
    ]
  };

  const expected = {
    subtotal: 1020, discount: 102, tax: 45.90, cgst: 22.95, sgst: 22.95, total: 963.90,
    lines: [[5, 640, 28.80], [5, 380, 17.10]]
  };
  assertFigures(order, expected, expected);
});

test('CURRENT BEHAVIOUR: #1004-style invoice applies the ₹150 SAVE10 cap', () => {
  const order = {
    coupon: 'SAVE10',
    items: [{ price: 1120, qty: 2, hsn: '1508' }]
  };

  const expected = {
    subtotal: 2240, discount: 150, tax: 104.50, cgst: 52.25, sgst: 52.25, total: 2194.50,
    lines: [[5, 2240, 104.50]]
  };
  assertFigures(order, expected, expected);
});

test('CURRENT BEHAVIOUR: #1008-style invoice matches checkout for 18% items without a coupon', () => {
  const order = {
    coupon: '',
    items: [
      { price: 140, qty: 1, hsn: '0902', gstRate: 18 },
      { price: 180, qty: 2, hsn: '2106' }
    ]
  };
  const expected = {
    subtotal: 500, discount: 0, tax: 90, cgst: 45, sgst: 45, total: 590,
    lines: [[18, 140, 25.20], [18, 360, 64.80]]
  };

  assertFigures(order, expected, expected);
});

test('invoice matches checkout for mixed HSN rates and a capped pre-tax coupon', () => {
  const order = {
    id: 1100,
    coupon: 'SAVE10',
    items: [
      { name: 'Groundnut oil', price: 1120, qty: 2, hsn: '1508' },
      { name: 'Ghee', price: 450, qty: 1, hsn: '0405' }
    ]
  };
  const expected = {
    subtotal: 2690, discount: 150, tax: 156.74, cgst: 78.37, sgst: 78.37, total: 2696.74,
    lines: [[5, 2240, 105.75], [12, 450, 50.99]]
  };

  assertFigures(order, expected, expected);

  const html = invoice.render({ ...order, total: expected.total });
  assert.match(html, /CGST \+ SGST \(Total GST\)<\/td><td class="r">₹156\.74/);
  assert.match(html, /Invoice Total<\/td><td class="r">₹2696\.74/);
  assert.doesNotMatch(html, /Accountant Reconciliation Notice/);
});

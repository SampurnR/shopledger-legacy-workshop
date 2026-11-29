const assert = require('node:assert/strict');
const test = require('node:test');
const invoice = require('../lib/invoice');
const orders = require('../lib/orders');
const pricing = require('../lib/pricing');

function billedOrder(items, coupon = '') {
  const db = { nextOrderId: 1, orders: [] };
  const totals = pricing.computeTotals(items, coupon);
  const order = orders.add(db, {
    date: '2021-11-15',
    items,
    coupon,
    ...totals
  });
  return { order, totals };
}

test('invoice uses the billed HSN rates and apportioned discount on a mixed-HSN order', () => {
  const { order, totals } = billedOrder([
    { id: 1, name: 'Rice', hsn: '1006', price: 200, qty: 2 },
    { id: 2, name: 'Ghee', hsn: '0405', price: 200, qty: 1 }
  ], 'SAVE10');

  assert.deepEqual(
    [order.subtotal, order.discount, order.tax, order.total],
    [600, 60, 39.6, 579.6]
  );
  assert.deepEqual(totals.lines.map(line => [
    line.gstPercent, line.discount, line.taxable, line.tax
  ]), [
    [5, 40, 360, 18],
    [12, 20, 180, 21.6]
  ]);
  assert.deepEqual([totals.cgst, totals.sgst], [19.8, 19.8]);

  const figures = invoice.computeInvoiceFigures(order);
  assert.deepEqual(figures, {
    subtotal: 600,
    discount: 60,
    tax: 39.6,
    cgst: 19.8,
    sgst: 19.8,
    total: 579.6,
    rows: [
      { name: 'Rice', sku: '-', hsn: '1006', qty: 2, price: 200, gstPercent: 5, line: 400, lineTax: 18 },
      { name: 'Ghee', sku: '-', hsn: '0405', qty: 1, price: 200, gstPercent: 12, line: 200, lineTax: 21.6 }
    ]
  });
});

test('invoice calculates GST after applying a flat coupon', () => {
  const { order } = billedOrder([{ price: 300, qty: 1, gstRate: 5 }], 'FLAT50');
  const { discount, tax, cgst, sgst, total } = invoice.computeInvoiceFigures(order);

  assert.deepEqual([order.discount, order.tax, order.total], [50, 12.5, 262.5]);
  assert.deepEqual([discount, tax, cgst, sgst, total], [50, 12.5, 6.25, 6.25, 262.5]);
});

test('invoice observes coupon caps, minimums and expiry', () => {
  const cases = [
    { coupon: 'SAVE10', price: 2000, discount: 150 },
    { coupon: 'FLAT50', price: 20, discount: 0 },
    { coupon: 'DIWALI20', price: 1000, discount: 0 }
  ];

  for (const { coupon, price, discount } of cases) {
    const { order } = billedOrder([{ price, qty: 1 }], coupon);
    assert.equal(order.discount, discount, coupon);
    assert.equal(invoice.computeInvoiceFigures(order).discount, discount, coupon);
  }
});

test('invoice uses the same zero and decimal GST rates as checkout', () => {
  const { order, totals } = billedOrder([
    { price: 100, qty: 1, gstRate: 0 },
    { price: 100, qty: 1, gstRate: 0.05 }
  ]);
  const figures = invoice.computeInvoiceFigures(order);

  assert.deepEqual(totals.lines.map(line => [line.gstPercent, line.tax]), [[0, 0], [5, 5]]);
  assert.deepEqual(figures.rows.map(row => [row.gstPercent, row.lineTax]), [[0, 0], [5, 5]]);
  assert.equal(order.total, 205);
  assert.equal(figures.total, 205);
});

test('invoice sums rounded line GST the same way as checkout', () => {
  const { order, totals } = billedOrder([
    { price: 0.10, qty: 1, gstRate: 5 },
    { price: 0.10, qty: 1, gstRate: 5 }
  ]);
  const figures = invoice.computeInvoiceFigures(order);

  assert.deepEqual([totals.tax, totals.cgst, totals.sgst, totals.total], [0.02, 0.01, 0.01, 0.22]);
  assert.deepEqual(figures.rows.map(row => row.lineTax), [0.01, 0.01]);
  assert.deepEqual([figures.tax, figures.cgst, figures.sgst, figures.total], [0.02, 0.01, 0.01, 0.22]);
});

test('invoice omits the reconciliation notice when totals agree', () => {
  const { order } = billedOrder([{ price: 100, qty: 2 }]);
  const html = invoice.render(order);

  assert.equal(order.total, 236);
  assert.ok(html.includes('<td>Invoice Total</td><td class="r">₹236.00</td>'));
  assert.doesNotMatch(html, /Accountant Reconciliation Notice/);
});

test('printed invoice matches the recorded bill and its per-line GST', () => {
  const { order } = billedOrder([
    { name: 'Rice', hsn: '1006', price: 200, qty: 2 },
    { name: 'Ghee', hsn: '0405', price: 200, qty: 1 }
  ], 'SAVE10');
  const figures = invoice.computeInvoiceFigures(order);

  assert.equal(figures.total, order.total, 'invoice total must equal the billed total');
  assert.equal(figures.tax, order.tax);
  assert.equal(figures.discount, order.discount);
  assert.deepEqual([figures.cgst, figures.sgst], [19.8, 19.8]);
  assert.deepEqual(figures.rows.map(row => [row.gstPercent, row.lineTax]), [[5, 18], [12, 21.6]]);

  const html = invoice.render(order);
  assert.ok(html.includes('<td>CGST + SGST (Total GST)</td><td class="r">₹39.60</td>'));
  assert.ok(html.includes('<td>Invoice Total</td><td class="r">₹579.60</td>'));
  assert.doesNotMatch(html, /Accountant Reconciliation Notice/);
});

test('invoice warns when the recorded total differs by one paisa', () => {
  const { order } = billedOrder([{ price: 100, qty: 2 }]);
  const html = invoice.render({ ...order, total: 236.01 });

  assert.ok(html.includes('differs from Order Ledger recorded total (₹236.01) by -₹0.01.'));
});

test('reprinting preserves the billed discount after a coupon is deactivated', (t) => {
  const { order } = billedOrder([{ price: 600, qty: 1 }], 'SAVE10');
  const { coupons } = require('../config');
  const originalActive = coupons.SAVE10.active;
  t.after(() => { coupons.SAVE10.active = originalActive; });
  coupons.SAVE10.active = false;

  const figures = invoice.computeInvoiceFigures(order);
  assert.deepEqual([figures.discount, figures.tax, figures.total], [60, 97.2, 637.2]);
  assert.equal(figures.rows[0].lineTax, 97.2);
  assert.doesNotMatch(invoice.render(order), /Accountant Reconciliation Notice/);
});

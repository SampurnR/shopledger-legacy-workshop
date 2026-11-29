const test = require('node:test');
const assert = require('node:assert/strict');
const pricing = require('../lib/pricing');
const invoice = require('../lib/invoice');
const reports = require('../lib/reports');

function amounts({ subtotal, discount, tax, cgst, sgst, total }) {
  return { subtotal, discount, tax, cgst, sgst, total };
}

test('Reprinting keeps the billed discount after the coupon expires', (t) => {
  const coupon = require('../config').coupons.FLAT50;
  const { order, billed } = compare([{ hsn: '0902', price: 300, qty: 1 }], 'FLAT50');
  const active = coupon.active;
  t.after(() => { coupon.active = active; });
  coupon.active = false;
  assert.deepEqual(amounts(invoice.computeInvoiceFigures(order)), amounts(billed));
});

function compare(items, coupon = '') {
  const billed = pricing.computeTotals(items, coupon);
  const { subtotal, discount, tax, total } = billed;
  const order = { id: 1, items, coupon, subtotal, discount, tax, total };
  return { billed, order, printed: invoice.computeInvoiceFigures(order) };
}

test('Invoice charges the billed 5% GST on rice', () => {
  const { printed } = compare([{ hsn: '1006', price: 100, qty: 1 }]);
  assert.deepEqual([printed.tax, printed.total], [5, 105]);
});

test('Checkout and invoice assign the odd paisa to CGST', () => {
  const { billed, printed } = compare([{ hsn: '0902', price: 100.05, qty: 1 }]);
  const expected = { subtotal: 100.05, discount: 0, tax: 18.01, cgst: 9.01, sgst: 9, total: 118.06 };
  assert.deepEqual(amounts(billed), expected);
  assert.deepEqual(amounts(printed), expected);
});

test('Invoice shows the billed 5% and 12% HSN lines', () => {
  const { billed, printed, order } = compare([
    { name: 'Rice', hsn: '1006', price: 50, qty: 2 },
    { name: 'Ghee', hsn: '0405', price: 200, qty: 1 }
  ]);
  assert.deepEqual(billed.lines.map(line => [line.gstPercent, line.tax]), [[5, 5], [12, 24]]);
  assert.deepEqual(printed.rows.map(row => [row.gstPercent, row.lineTax]), [[5, 5], [12, 24]]);
  assert.deepEqual(amounts(billed), { subtotal: 300, discount: 0, tax: 29, cgst: 14.5, sgst: 14.5, total: 329 });
  assert.deepEqual(amounts(printed), amounts(billed));
  const html = invoice.render(order);
  assert.match(html, /Total GST\)<\/td><td[^>]*>₹29\.00/);
  assert.match(html, /Invoice Total<\/td><td[^>]*>₹329\.00/);
  assert.doesNotMatch(html, /Accountant Reconciliation Notice/);
});

test('SAVE10 respects the cap and reduces taxable value', () => {
  const { billed, printed } = compare([{ hsn: '0902', price: 2000, qty: 1 }], 'SAVE10');
  assert.deepEqual(amounts(billed), { subtotal: 2000, discount: 150, tax: 333, cgst: 166.5, sgst: 166.5, total: 2183 });
  assert.deepEqual(amounts(printed), amounts(billed));
});

test('FLAT50 reduces taxable value on the invoice', () => {
  const { billed, printed } = compare([{ hsn: '0902', price: 300, qty: 1 }], 'FLAT50');
  assert.deepEqual(amounts(billed), { subtotal: 300, discount: 50, tax: 45, cgst: 22.5, sgst: 22.5, total: 295 });
  assert.deepEqual(amounts(printed), amounts(billed));
});

test('Reconciliation matches GST and total for a percentage discount', () => {
  const { billed, printed, order } = compare([{ hsn: '0902', price: 500, qty: 1 }], 'SAVE10');
  assert.deepEqual(amounts(billed), { subtotal: 500, discount: 50, tax: 81, cgst: 40.5, sgst: 40.5, total: 531 });
  assert.deepEqual(amounts(printed), amounts(billed));
  assert.doesNotMatch(invoice.render(order), /Accountant Reconciliation Notice/);
  const reconciliation = reports.getGstReconciliation({ orders: [order] });
  assert.equal(reconciliation.mismatchCount, 0);
  assert.equal(reconciliation.rows[0].delta, 0);
});

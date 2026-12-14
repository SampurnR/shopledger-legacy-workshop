const test = require('node:test');
const assert = require('node:assert/strict');
const invoice = require('../lib/invoice');
const pricing = require('../lib/pricing');

// These fixtures model checkout's saved lines, which omit the optional gstRate.
const orders = {
  1001: { items: [
    { name: 'Rice', hsn: '1006', price: 60, qty: 10 },
    { name: 'Ghee', hsn: '0405', price: 400, qty: 1 }
  ], coupon: '' },
  1002: { items: [
    { name: 'Rice', hsn: '1006', price: 100, qty: 10 }
  ], coupon: 'SAVE10' },
  1004: { items: [
    { name: 'Ghee', hsn: '0405', price: 560, qty: 4 }
  ], coupon: 'SAVE10' },
  1008: { items: [
    { name: 'Tea', hsn: '0902', price: 215, qty: 2 },
    { name: 'Coffee', hsn: '0901', price: 200, qty: 1 }
  ], coupon: '' }
};

function totals({ subtotal, discount, tax, cgst, sgst, total }) {
  return { subtotal, discount, tax, cgst, sgst, total };
}

test('CURRENT BEHAVIOUR: #1001 invoice uses the 5% and 12% HSN slabs', () => {
  const order = orders[1001];
  const checkout = pricing.computeTotals(order.items, order.coupon);
  const printed = invoice.computeInvoiceFigures(order);

  assert.deepEqual(totals(checkout), { subtotal: 1000, discount: 0, tax: 78, cgst: 39, sgst: 39, total: 1078 });
  assert.deepEqual(totals(printed), { subtotal: 1000, discount: 0, tax: 78, cgst: 39, sgst: 39, total: 1078 });
  assert.deepEqual(printed.rows.map(({ gstPercent, lineTax }) => [gstPercent, lineTax]), [[5, 30], [12, 48]]);
});

test('CURRENT BEHAVIOUR: #1002 invoice applies SAVE10 before GST', () => {
  const order = orders[1002];
  const checkout = pricing.computeTotals(order.items, order.coupon);
  const printed = invoice.computeInvoiceFigures(order);

  assert.deepEqual(totals(checkout), { subtotal: 1000, discount: 100, tax: 45, cgst: 22.5, sgst: 22.5, total: 945 });
  assert.deepEqual(totals(printed), { subtotal: 1000, discount: 100, tax: 45, cgst: 22.5, sgst: 22.5, total: 945 });
  assert.deepEqual(printed.rows.map(({ gstPercent, lineTax }) => [gstPercent, lineTax]), [[5, 45]]);
});

test('CURRENT BEHAVIOUR: #1004 invoice caps SAVE10 at 150', () => {
  const order = orders[1004];
  const checkout = pricing.computeTotals(order.items, order.coupon);
  const printed = invoice.computeInvoiceFigures(order);

  assert.deepEqual(totals(checkout), { subtotal: 2240, discount: 150, tax: 250.8, cgst: 125.4, sgst: 125.4, total: 2340.8 });
  assert.deepEqual(totals(printed), { subtotal: 2240, discount: 150, tax: 250.8, cgst: 125.4, sgst: 125.4, total: 2340.8 });
  assert.deepEqual(printed.rows.map(({ gstPercent, lineTax }) => [gstPercent, lineTax]), [[12, 250.8]]);
});

test('CURRENT BEHAVIOUR: #1008 all-18% invoice matches checkout without a coupon', () => {
  const order = orders[1008];
  const checkout = pricing.computeTotals(order.items, order.coupon);
  const printed = invoice.computeInvoiceFigures(order);
  const expected = { subtotal: 630, discount: 0, tax: 113.4, cgst: 56.7, sgst: 56.7, total: 743.4 };

  assert.deepEqual(totals(checkout), expected);
  assert.deepEqual(totals(printed), expected);
  assert.deepEqual(printed.rows.map(({ gstPercent, lineTax }) => [gstPercent, lineTax]), [[18, 77.4], [18, 36]]);
});

test('invoice matches checkout for mixed HSNs with a capped SAVE10 discount', () => {
  const items = [orders[1001].items[0], { ...orders[1001].items[1], price: 1640 }];
  const coupon = 'SAVE10';
  const checkout = pricing.computeTotals(items, coupon);
  const printed = invoice.computeInvoiceFigures({ items, coupon, ...totals(checkout) });

  assert.equal(checkout.subtotal, 2240);
  assert.equal(checkout.discount, 150);
  assert.deepEqual(
    {
      totals: totals(printed),
      lines: printed.rows.map(({ gstPercent, lineTax }) => [gstPercent, lineTax])
    },
    {
      totals: totals(checkout),
      lines: checkout.lines.map(({ gstPercent, tax }) => [gstPercent, tax])
    }
  );
});

const assert = require('node:assert/strict');
const test = require('node:test');
const invoice = require('../lib/invoice');
const pricing = require('../lib/pricing');

test('the printed invoice matches checkout GST and total for a discounted 5% HSN order', () => {
  const items = [{ name: 'Rice', hsn: '1006', price: 1020, qty: 1 }];
  const coupon = 'SAVE10';
  const checkout = pricing.computeTotals(items, coupon);
  const printed = invoice.computeInvoiceFigures({ items, coupon });

  assert.equal(checkout.tax, 45.9);
  assert.equal(checkout.total, 963.9);
  assert.deepEqual(
    { tax: printed.tax, total: printed.total },
    { tax: checkout.tax, total: checkout.total },
  );
});

test('the invoice uses checkout HSN rates and line GST for a mixed-rate order', () => {
  const items = [
    { name: 'Rice', hsn: '1006', price: 600, qty: 1 },
    { name: 'Ghee', hsn: '0405', price: 400, qty: 1 },
  ];
  const checkout = pricing.computeTotals(items, '');
  const order = { id: 1, items, coupon: '', total: checkout.total };
  const printed = invoice.computeInvoiceFigures(order);

  assert.deepEqual(checkout.lines.map((line) => line.gstPercent), [5, 12]);
  assert.deepEqual(printed.rows.map((line) => line.gstPercent), [5, 12]);
  assert.deepEqual(printed.rows.map((line) => line.lineTax), [30, 48]);
  assert.equal(checkout.tax, 78);
  assert.equal(checkout.total, 1078);
  assert.equal(printed.tax, 78);
  assert.equal(printed.total, 1078);

  const html = invoice.render(order);
  assert.doesNotMatch(html, /Accountant Reconciliation Notice/);
  assert.match(html, /Invoice Total<\/td><td class="r">₹1078\.00/);
});

test('the invoice honors the ₹150 SAVE10 cap and calculates GST after discount', () => {
  const items = [{ name: 'Tea', hsn: '0902', price: 1000, qty: 2 }];
  const coupon = 'SAVE10';
  const checkout = pricing.computeTotals(items, coupon);
  const printed = invoice.computeInvoiceFigures({ items, coupon });

  assert.equal(checkout.discount, 150);
  assert.equal(checkout.tax, 333);
  assert.equal(checkout.total, 2183);
  assert.equal(printed.discount, 150);
  assert.equal(printed.tax, 333);
  assert.equal(printed.total, 2183);
});

test('the invoice and checkout agree for an 18% HSN item with no coupon', () => {
  const items = [{ name: 'Tea', hsn: '0902', price: 100, qty: 1 }];
  const checkout = pricing.computeTotals(items, '');
  const printed = invoice.computeInvoiceFigures({ items, coupon: '' });

  assert.equal(checkout.tax, 18);
  assert.equal(checkout.total, 118);
  assert.equal(printed.tax, checkout.tax);
  assert.equal(printed.total, checkout.total);
});

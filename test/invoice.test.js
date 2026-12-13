const test = require('node:test');
const assert = require('node:assert/strict');
const invoice = require('../lib/invoice');
const pricing = require('../lib/pricing');

test('order #1001 uses each HSN rate and matches checkout', () => {
  const order = {
    id: 1001,
    items: [
      { name: 'Chai', hsn: '0902', price: 140, qty: 2 },
      { name: 'Toor Dal', hsn: '0713', price: 165, qty: 2 }
    ],
    coupon: '',
    total: 676.90
  };
  const figures = invoice.computeInvoiceFigures(order);
  const checkout = pricing.computeTotals(order.items, order.coupon);

  assert.deepEqual(figures.rows.map(row => row.gstPercent), [18, 5]);
  assert.deepEqual(figures.rows.map(row => row.lineTax), [50.40, 16.50]);
  assert.equal(figures.tax, 66.90);
  assert.equal(figures.total, order.total);
  assert.equal(figures.total, checkout.total);
  assert.doesNotMatch(invoice.render(order), /Accountant Reconciliation Notice/);
});

test('explicit GST rates take precedence over HSN, including zero', () => {
  const items = [0, 12, 0.12].map(gstRate => ({
    hsn: '0713', gstRate, price: 100, qty: 1
  }));
  const figures = invoice.computeInvoiceFigures({ items });
  assert.deepEqual(figures.rows.map(row => row.lineTax), [0, 12, 12]);
});

test('an unknown HSN with no explicit rate uses the default GST', () => {
  const items = [{ hsn: 'unknown', price: 100, qty: 1 }];
  assert.equal(invoice.computeInvoiceFigures({ items }).tax, 18);
});

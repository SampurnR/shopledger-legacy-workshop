const { test } = require('node:test');
const assert = require('node:assert/strict');

const pricing = require('../lib/pricing');

test('GST is summed across item lines before the order tax total is rounded', () => {
  const items = [1, 2, 3].map((id) => ({
    id,
    name: `Rice item ${id}`,
    hsn: '1006', // configured at 5% GST
    price: 0.1,
    qty: 1
  }));

  const totals = pricing.computeTotals(items, '');

  // The line breakdown retains cent-rounded amounts, while the order tax
  // is calculated by summing raw line tax (0.015) and rounding once.
  assert.deepEqual(totals.lines.map((line) => line.tax), [0.01, 0.01, 0.01]);
  assert.equal(totals.subtotal, 0.3);
  assert.equal(totals.tax, 0.02);
  assert.equal(totals.total, 0.32);
});

test('single-line GST baseline rounds the line tax to cents', () => {
  const totals = pricing.computeTotals([
    { id: 1, name: 'Rice', hsn: '1006', price: 100, qty: 1 }
  ], '');

  assert.equal(totals.lines[0].tax, 5);
  assert.equal(totals.tax, 5);
  assert.equal(totals.total, 105);
});

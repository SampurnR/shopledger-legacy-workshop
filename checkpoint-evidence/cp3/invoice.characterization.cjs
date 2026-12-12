const test = require('node:test');
const assert = require('node:assert/strict');
const invoice = require('../../lib/invoice');

// CP3 records the starter's existing invoice behaviour before the fix.
// All fixtures are in memory; the JSON store is never imported or touched.
test('CURRENT BEHAVIOUR: HSN 5% item without gstRate falls back to 18% GST', () => {
  const figures = invoice.computeInvoiceFigures({
    items: [
      { name: 'Rice', hsn: '1006', price: 640, qty: 1 },
      { name: 'Sunflower oil', hsn: '1512', price: 190, qty: 2 }
    ],
    coupon: 'SAVE10'
  });

  assert.equal(figures.subtotal, 1020);
  assert.equal(figures.tax, 183.6);
  assert.equal(figures.discount, 120.36);
  assert.equal(figures.total, 1083.24);
  assert.deepEqual(figures.rows.map((row) => row.gstPercent), [18, 18]);
});

test('CURRENT BEHAVIOUR: SAVE10 discount includes tax and ignores its ₹150 cap', () => {
  const figures = invoice.computeInvoiceFigures({
    items: [{ name: 'Groundnut oil', hsn: '1508', price: 1120, qty: 2 }],
    coupon: 'SAVE10'
  });

  assert.equal(figures.subtotal, 2240);
  assert.equal(figures.tax, 403.2);
  assert.equal(figures.discount, 264.32);
  assert.equal(figures.total, 2378.88);
});

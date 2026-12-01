const { test } = require('node:test');
const assert = require('node:assert/strict');
const invoice = require('../lib/invoice');

const riceAndOil = {
  id: 1002, total: 963.90, coupon: 'SAVE10',
  items: [
    { name: 'Rice', sku: 'R1', hsn: '1006', qty: 1, price: 640 },
    { name: 'Oil', sku: 'O1', hsn: '1512', qty: 2, price: 190 }
  ]
};

test('empty invoice has no rows or charges', () => {
  assert.deepEqual(invoice.computeInvoiceFigures({}), {
    subtotal: 0, discount: 0, tax: 0, cgst: 0, sgst: 0, total: 0, rows: []
  });
});

test('18 percent sale preserves gross amount, item identity and GST split', () => {
  const figures = invoice.computeInvoiceFigures({
    items: [{ name: 'Tea', sku: 'T1', hsn: '0902', qty: 2, price: 50 }]
  });
  assert.deepEqual(figures, {
    subtotal: 100, discount: 0, tax: 18, cgst: 9, sgst: 9, total: 118,
    rows: [{ name: 'Tea', sku: 'T1', hsn: '0902', qty: 2, price: 50,
      gstPercent: 18, line: 100, lineTax: 18 }]
  });
});

test('SAVE10 discounts the subtotal before applying HSN tax', () => {
  const { tax, discount, total } = invoice.computeInvoiceFigures(riceAndOil);
  assert.deepEqual({ tax, discount, total }, { tax: 45.90, discount: 102, total: 963.90 });
});

test('SAVE10 on 2240 caps the discount at 150', () => {
  const figures = invoice.computeInvoiceFigures({
    coupon: 'SAVE10', items: [{ hsn: '1508', price: 1120, qty: 2 }]
  });
  assert.equal(figures.discount, 150);
  assert.equal(figures.total, 2194.50);
});

test('flat discount is apportioned across 12 and 18 percent items', () => {
  const figures = invoice.computeInvoiceFigures({
    coupon: 'FLAT50',
    items: [{ hsn: '0405', price: 260, qty: 1 }, { hsn: '0902', price: 140, qty: 1 }]
  });
  assert.deepEqual(figures.rows.map(row => row.lineTax), [27.30, 22.05]);
  assert.equal(figures.total, 399.35);
  assert.equal(figures.cgst, 24.68);
  assert.equal(figures.sgst, 24.67);
});

test('invoice retains the reconciliation warning for a genuine ledger difference', () => {
  assert.match(invoice.render({ ...riceAndOil, total: 900 }), /Accountant Reconciliation Notice/);
});

test('printed invoice 1002 matches checkout amounts and per-item GST', () => {
  const figures = invoice.computeInvoiceFigures(riceAndOil);
  assert.equal(figures.total, 963.90);
  assert.equal(figures.tax, 45.90);
  assert.deepEqual(figures.rows.map(row => row.lineTax), [28.80, 17.10]);
  const html = invoice.render(riceAndOil);
  assert.match(html, /₹963\.90/);
  assert.doesNotMatch(html, /Accountant Reconciliation Notice/);
});

const test = require('node:test');
const assert = require('node:assert/strict');

const pricing = require('../lib/pricing');
const invoice = require('../lib/invoice');

function makeOrder(items, coupon) {
  const totals = pricing.computeTotals(items, coupon || '');
  return {
    id: 1001,
    items,
    coupon: coupon || '',
    subtotal: totals.subtotal,
    discount: totals.discount,
    tax: totals.tax,
    total: totals.total
  };
}

test('invoice figures match order pricing for HSN GST slabs', () => {
  const items = [{ id: 1, name: 'Rice', hsn: '1006', price: 100, qty: 1 }];
  const order = makeOrder(items);
  const figures = invoice.computeInvoiceFigures(order);

  assert.equal(order.tax, 5);
  assert.equal(order.total, 105);
  assert.equal(figures.rows[0].gstPercent, 5);
  assert.equal(figures.tax, order.tax);
  assert.equal(figures.total, order.total);
});

test('invoice figures match order pricing after coupon discount allocation', () => {
  const items = [{ id: 2, name: 'Rice', hsn: '1006', price: 600, qty: 1 }];
  const order = makeOrder(items, 'SAVE10');
  const figures = invoice.computeInvoiceFigures(order);

  assert.equal(order.discount, 60);
  assert.equal(order.tax, 27);
  assert.equal(order.total, 567);
  assert.equal(figures.discount, order.discount);
  assert.equal(figures.tax, order.tax);
  assert.equal(figures.total, order.total);
  assert.equal(figures.rows[0].lineTax, 27);
});

test('invoice GST rows sum to the same total GST reported on the invoice', () => {
  const order = {
    items: [
      { name: 'First', price: 0.05, qty: 1, gstRate: 10 },
      { name: 'Second', price: 0.05, qty: 1, gstRate: 10 }
    ],
    coupon: ''
  };
  const figures = invoice.computeInvoiceFigures(order);

  assert.deepEqual(figures.rows.map((row) => row.lineTax), [0.01, 0.01]);
  assert.equal(figures.tax, 0.02);
  assert.equal(figures.cgst, 0.01);
  assert.equal(figures.sgst, 0.01);
  assert.equal(figures.total, 0.12);
});

test('invoice honors explicit gstRate as a whole-number percent', () => {
  const figures = invoice.computeInvoiceFigures({
    items: [{ name: 'Item', price: 100, qty: 1, gstRate: 5 }],
    coupon: ''
  });

  assert.equal(figures.rows[0].gstPercent, 5);
  assert.equal(figures.tax, 5);
  assert.equal(figures.total, 105);
});

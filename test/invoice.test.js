const test = require('node:test');
const assert = require('node:assert/strict');

const invoice = require('../lib/invoice');
const pricing = require('../lib/pricing');

function orderWith(items, coupon = '') {
  const billed = pricing.computeTotals(items, coupon);
  return {
    id: 1,
    date: '01/01/2022',
    customer: 'Walk-in',
    paymentMode: 'cash',
    status: 'completed',
    items,
    coupon,
    subtotal: billed.subtotal,
    discount: billed.discount,
    tax: billed.tax,
    total: billed.total
  };
}

test('invoice figures and GST breakdown match the amount billed for an HSN item with a coupon', () => {
  const order = orderWith([{ id: 1, sku: 'GRN-001', name: 'Rice', hsn: '1006', price: 640, qty: 1 }], 'SAVE10');
  const figures = invoice.computeInvoiceFigures(order);

  assert.deepEqual(
    { subtotal: figures.subtotal, discount: figures.discount, tax: figures.tax, total: figures.total },
    { subtotal: order.subtotal, discount: order.discount, tax: order.tax, total: order.total }
  );
  assert.equal(figures.cgst + figures.sgst, order.tax);
  assert.equal(figures.rows[0].gstPercent, 5);
  assert.equal(figures.rows[0].lineTax, 28.8);
  assert.doesNotMatch(invoice.render(order), /Accountant Reconciliation Notice/);
});

test('HSN-only order lines use the same 5% GST on invoice and bill', () => {
  const order = orderWith([{ id: 1, sku: 'RICE', name: 'Rice', hsn: '1006', price: 100, qty: 1 }]);
  const figures = invoice.computeInvoiceFigures(order);

  assert.equal(order.tax, 5);
  assert.equal(order.total, 105);
  assert.deepEqual(
    { tax: figures.tax, cgst: figures.cgst, sgst: figures.sgst, total: figures.total },
    { tax: 5, cgst: 2.5, sgst: 2.5, total: 105 }
  );
  assert.equal(figures.rows[0].gstPercent, 5);
  assert.equal(figures.rows[0].lineTax, 5);
});

test('CURRENT BEHAVIOUR: explicit numeric gstRate overrides HSN on the invoice', () => {
  const order = orderWith([{ id: 1, name: 'Rice', hsn: '1006', gstRate: 12, price: 100, qty: 1 }]);
  const figures = invoice.computeInvoiceFigures(order);

  assert.equal(order.tax, 12);
  assert.equal(figures.rows[0].gstPercent, 12);
  assert.equal(figures.tax, 12);
  assert.equal(figures.total, 112);
});

test('invoice percentage coupon matches the billed discount and post-discount GST', () => {
  const order = orderWith([{ id: 1, name: 'Rice', hsn: '1006', price: 1000, qty: 1 }], 'SAVE10');
  const figures = invoice.computeInvoiceFigures(order);

  assert.deepEqual(
    { discount: order.discount, tax: order.tax, total: order.total },
    { discount: 100, tax: 45, total: 945 }
  );
  assert.deepEqual(
    { discount: figures.discount, tax: figures.tax, total: figures.total },
    { discount: 100, tax: 45, total: 945 }
  );
});

test('invoice does not apply a flat coupon below its minimum', () => {
  const order = orderWith([{ id: 1, name: 'Tea', hsn: '0902', price: 100, qty: 1 }], 'FLAT50');
  const figures = invoice.computeInvoiceFigures(order);

  assert.equal(order.discount, 0);
  assert.equal(order.total, 118);
  assert.equal(figures.discount, 0);
  assert.equal(figures.total, 118);
});

test('invoice tax totals the same rounded line taxes as billing', () => {
  const order = orderWith([
    { id: 1, name: 'A', hsn: '0902', price: 0.03, qty: 1 },
    { id: 2, name: 'B', hsn: '0902', price: 0.03, qty: 1 }
  ]);
  const figures = invoice.computeInvoiceFigures(order);

  assert.deepEqual(figures.rows.map((row) => row.lineTax), [0.01, 0.01]);
  assert.equal(figures.tax, 0.02);
  assert.deepEqual({ cgst: figures.cgst, sgst: figures.sgst }, { cgst: 0.01, sgst: 0.01 });
  assert.equal(order.tax, 0.02);
});

test('rendered invoice shows the billed total without a mismatch notice', () => {
  const order = orderWith([{ id: 1, sku: 'RICE', name: 'Rice', hsn: '1006', price: 100, qty: 1 }]);
  const html = invoice.render(order);

  assert.match(html, /5%<\/td>/);
  assert.match(html, /Invoice Total<\/td><td class="r">₹105\.00<\/td>/);
  assert.doesNotMatch(html, /Accountant Reconciliation Notice/);
});

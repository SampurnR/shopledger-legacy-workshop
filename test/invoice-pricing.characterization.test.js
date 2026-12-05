'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');

const pricing = require('../lib/pricing');
const invoice = require('../lib/invoice');
const config = require('../config');

// These fixtures mirror the order-line shape created by routes/orders.js.
// They are deliberately in memory; none of these tests read data/db.json.
function makeOrder(items, coupon) {
  const billed = pricing.computeTotals(items, coupon || '');
  return {
    id: 9001,
    date: '2026-12-05',
    customer: 'Characterization Fixture',
    paymentMode: 'cash',
    status: 'completed',
    items,
    coupon: coupon || '',
    subtotal: billed.subtotal,
    discount: billed.discount,
    tax: billed.tax,
    total: billed.total,
  };
}

function assertInvoiceMatchesCheckout(order) {
  const billed = pricing.computeTotals(order.items, order.coupon);
  const figures = invoice.computeInvoiceFigures(order);

  assert.equal(figures.subtotal, billed.subtotal);
  assert.equal(figures.discount, billed.discount);
  assert.equal(figures.tax, billed.tax);
  assert.equal(figures.cgst, billed.cgst);
  assert.equal(figures.sgst, billed.sgst);
  assert.equal(figures.total, billed.total);
  assert.deepEqual(
    figures.rows.map((row) => ({ gstPercent: row.gstPercent, lineTax: row.lineTax })),
    billed.lines.map((line) => ({ gstPercent: line.gstPercent, lineTax: line.tax })),
  );
  return figures;
}

test('pricing applies the HSN slab to each line after apportioning the coupon', () => {
  const items = [
    { id: 1, name: 'Rice', sku: 'RICE', hsn: '1006', price: 200, qty: 1 },
    { id: 2, name: 'Tea', sku: 'TEA', hsn: '0902', price: 200, qty: 1 },
  ];

  const totals = pricing.computeTotals(items, 'FLAT50');

  assert.equal(totals.subtotal, 400);
  assert.equal(totals.discount, 50);
  assert.equal(totals.taxable, 350);
  assert.equal(totals.lines[0].tax, 8.75);
  assert.equal(totals.lines[1].tax, 31.5);
  assert.equal(totals.tax, 40.25);
  assert.equal(totals.cgst, 20.13);
  assert.equal(totals.sgst, 20.12);
  assert.equal(totals.total, 390.25);
});

test('invoice uses the HSN slab when an order line has no explicit gstRate', () => {
  const order = makeOrder([
    { id: 1, name: 'Rice', sku: 'RICE', hsn: '1006', price: 1000, qty: 1 },
  ]);
  const figures = assertInvoiceMatchesCheckout(order);

  assert.equal(figures.rows[0].gstPercent, 5);
  assert.equal(figures.tax, 50);
  assert.equal(figures.cgst, 25);
  assert.equal(figures.sgst, 25);
  assert.equal(figures.total, 1050);
});

test('invoice applies a percent coupon to subtotal before calculating GST', () => {
  const order = makeOrder([
    { id: 1, name: 'Rice', sku: 'RICE', hsn: '1006', price: 1000, qty: 1 },
  ], 'SAVE10');
  const figures = assertInvoiceMatchesCheckout(order);

  assert.equal(figures.discount, 100);
  assert.equal(figures.tax, 45);
  assert.equal(figures.total, 945);
});

test('invoice honors a coupon minimum subtotal', () => {
  const order = makeOrder([
    { id: 1, name: 'Rice', sku: 'RICE', hsn: '1006', price: 100, qty: 1 },
  ], 'SAVE10');
  const figures = assertInvoiceMatchesCheckout(order);

  assert.equal(config.coupons.SAVE10.minOrder, 500);
  assert.equal(figures.discount, 0);
  assert.equal(figures.tax, 5);
  assert.equal(figures.total, 105);
});

test('invoice honors a coupon maximum discount', () => {
  const order = makeOrder([
    { id: 1, name: 'Rice', sku: 'RICE', hsn: '1006', price: 10000, qty: 1 },
  ], 'SAVE10');
  const figures = assertInvoiceMatchesCheckout(order);

  assert.equal(config.coupons.SAVE10.maxDiscount, 150);
  assert.equal(figures.discount, 150);
  assert.equal(figures.tax, 492.5);
  assert.equal(figures.total, 10342.5);
});

test('invoice figures and rendered reconciliation notice match checkout for an HSN-priced coupon order', () => {
  const order = makeOrder([
    { id: 1, name: 'Rice', sku: 'RICE', hsn: '1006', price: 640, qty: 1 },
  ], 'SAVE10');
  const figures = assertInvoiceMatchesCheckout(order);
  const html = invoice.render(order);

  assert.equal(figures.discount, 64);
  assert.equal(figures.tax, 28.8);
  assert.equal(figures.cgst, 14.4);
  assert.equal(figures.sgst, 14.4);
  assert.equal(figures.total, 604.8);
  assert.match(html, /5%/);
  assert.match(html, /₹604\.80/);
  assert.doesNotMatch(html, /Accountant Reconciliation Notice/);
});

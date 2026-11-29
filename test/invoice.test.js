'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const pricing = require('../lib/pricing');
const invoice = require('../lib/invoice');
const reports = require('../lib/reports');

function riceOrder(overrides) {
  return Object.assign({
    id: 42,
    date: '29/11/2026',
    customer: 'Test Customer',
    paymentMode: 'cash',
    status: 'completed',
    items: [{
      id: 1,
      sku: 'GRN-001',
      name: 'Rice',
      hsn: '1006',
      price: 640,
      qty: 1
    }],
    coupon: '',
    subtotal: 640,
    discount: 0,
    tax: 32,
    total: 672
  }, overrides);
}

test('CURRENT BEHAVIOUR — invoice figures match the GST and total calculated when the order is priced', function () {
  const order = riceOrder({ coupon: 'SAVE10' });
  const billed = pricing.computeTotals(order.items, order.coupon);
  const invoiceFigures = invoice.computeInvoiceFigures(order);

  assert.deepEqual(
    {
      subtotal: invoiceFigures.subtotal,
      discount: invoiceFigures.discount,
      tax: invoiceFigures.tax,
      cgst: invoiceFigures.cgst,
      sgst: invoiceFigures.sgst,
      total: invoiceFigures.total,
      lineGstPercent: invoiceFigures.rows[0].gstPercent,
      lineTax: invoiceFigures.rows[0].lineTax
    },
    {
      subtotal: billed.subtotal,
      discount: billed.discount,
      tax: billed.tax,
      cgst: billed.cgst,
      sgst: billed.sgst,
      total: billed.total,
      lineGstPercent: billed.lines[0].gstPercent,
      lineTax: billed.lines[0].tax
    }
  );
});

test('CURRENT BEHAVIOUR — invoice uses the same HSN slab as order pricing when order lines only contain HSN', function () {
  const order = riceOrder();
  const billed = pricing.computeTotals(order.items, order.coupon);
  const invoiceFigures = invoice.computeInvoiceFigures(order);

  assert.deepEqual(
    { subtotal: billed.subtotal, discount: billed.discount, tax: billed.tax, cgst: billed.cgst, sgst: billed.sgst, total: billed.total },
    { subtotal: 640, discount: 0, tax: 32, cgst: 16, sgst: 16, total: 672 }
  );
  assert.deepEqual(
    {
      subtotal: invoiceFigures.subtotal,
      discount: invoiceFigures.discount,
      tax: invoiceFigures.tax,
      cgst: invoiceFigures.cgst,
      sgst: invoiceFigures.sgst,
      total: invoiceFigures.total,
      lineGstPercent: invoiceFigures.rows[0].gstPercent,
      lineTax: invoiceFigures.rows[0].lineTax
    },
    { subtotal: 640, discount: 0, tax: 32, cgst: 16, sgst: 16, total: 672, lineGstPercent: 5, lineTax: 32 }
  );
});

test('CURRENT BEHAVIOUR — invoice percentage coupon figures match the billed discount and GST', function () {
  const order = riceOrder({ coupon: 'SAVE10' });
  const billed = pricing.computeTotals(order.items, order.coupon);
  const invoiceFigures = invoice.computeInvoiceFigures(order);

  assert.deepEqual(
    { subtotal: billed.subtotal, discount: billed.discount, tax: billed.tax, total: billed.total },
    { subtotal: 640, discount: 64, tax: 28.8, total: 604.8 }
  );
  assert.deepEqual(
    { subtotal: invoiceFigures.subtotal, discount: invoiceFigures.discount, tax: invoiceFigures.tax, total: invoiceFigures.total },
    { subtotal: 640, discount: 64, tax: 28.8, total: 604.8 }
  );
});

test('CURRENT BEHAVIOUR — invoice applies the configured percentage coupon maximum discount', function () {
  const order = riceOrder({
    items: [{ id: 1, sku: 'GRN-001', name: 'Rice', hsn: '1006', price: 4000, qty: 1 }],
    subtotal: 4000,
    coupon: 'WHOLESALE15'
  });
  const billed = pricing.computeTotals(order.items, order.coupon);
  const invoiceFigures = invoice.computeInvoiceFigures(order);

  assert.deepEqual(
    { discount: billed.discount, tax: billed.tax, total: billed.total },
    { discount: 400, tax: 180, total: 3780 }
  );
  assert.deepEqual(
    { discount: invoiceFigures.discount, tax: invoiceFigures.tax, total: invoiceFigures.total },
    { discount: 400, tax: 180, total: 3780 }
  );
});

test('CURRENT BEHAVIOUR — invoice render prints the priced total and GST without a mismatch notice', function () {
  const order = riceOrder();
  const html = invoice.render(order);

  assert.match(html, /CGST \+ SGST \(Total GST\)<\/td><td class="r">₹32\.00/);
  assert.match(html, /Invoice Total<\/td><td class="r">₹672\.00/);
  assert.doesNotMatch(html, /Accountant Reconciliation Notice/);
});

test('CURRENT BEHAVIOUR — GST reconciliation matches billed invoice figures and excludes cancelled orders', function () {
  const order = riceOrder();
  const cancelled = riceOrder({ id: 43, status: 'cancelled', total: 999 });
  const result = reports.getGstReconciliation({ orders: [order, cancelled] });

  assert.equal(result.totalChecked, 1);
  assert.equal(result.mismatchCount, 0);
  assert.equal(result.totalDelta, 0);
  assert.deepEqual(result.rows[0], {
    orderId: 42,
    date: '29/11/2026',
    customer: 'Test Customer',
    coupon: '',
    ledgerSubtotal: 640,
    ledgerDiscount: 0,
    ledgerTax: 32,
    ledgerTotal: 672,
    invoiceDiscount: 0,
    invoiceTax: 32,
    invoiceTotal: 672,
    delta: 0,
    matched: true
  });
});

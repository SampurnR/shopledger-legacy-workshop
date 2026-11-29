'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');

const invoice = require('../lib/invoice');
const pricing = require('../lib/pricing');
const reports = require('../lib/reports');
const tax = require('../lib/tax');

function order(overrides = {}) {
  return {
    id: 42,
    date: '01/04/2022',
    customer: 'In-memory customer',
    paymentMode: 'cash',
    status: 'completed',
    coupon: '',
    items: [{ id: 1, sku: 'RICE-1', name: 'Rice', hsn: '1006', price: 100, qty: 1 }],
    subtotal: 100,
    discount: 0,
    tax: 5,
    total: 105,
    ...overrides
  };
}

test('invoice figures match the billed order totals and per-line GST breakdown', () => {
  const items = [
    { id: 1, sku: 'RICE-1', name: 'Rice', hsn: '1006', price: 100, qty: 1 },
    { id: 2, sku: 'TEA-1', name: 'Tea', hsn: '0902', price: 200, qty: 1 }
  ];
  const billed = pricing.computeTotals(items, 'WELCOME');
  const invoiceFigures = invoice.computeInvoiceFigures(order({
    items,
    coupon: 'WELCOME',
    subtotal: billed.subtotal,
    discount: billed.discount,
    tax: billed.tax,
    total: billed.total
  }));

  assert.deepEqual(
    {
      subtotal: invoiceFigures.subtotal,
      discount: invoiceFigures.discount,
      tax: invoiceFigures.tax,
      cgst: invoiceFigures.cgst,
      sgst: invoiceFigures.sgst,
      total: invoiceFigures.total
    },
    {
      subtotal: billed.subtotal,
      discount: billed.discount,
      tax: billed.tax,
      cgst: billed.cgst,
      sgst: billed.sgst,
      total: billed.total
    }
  );
  assert.deepEqual(invoiceFigures.rows.map(({ gstPercent, lineTax }) => ({ gstPercent, lineTax })),
    billed.lines.map(({ gstPercent, tax }) => ({ gstPercent, lineTax: tax })));
});

test('invoice matches the accountant sample orders, including SAVE10 cap and mixed HSN slabs', () => {
  const cases = [
    {
      id: 1001,
      coupon: '',
      items: [
        { id: 8, sku: 'BEV-001', name: 'Tea', hsn: '0902', price: 140, qty: 2 },
        { id: 2, sku: 'GRN-002', name: 'Dal', hsn: '0713', price: 165, qty: 2 }
      ],
      expected: { subtotal: 610, discount: 0, tax: 66.9, cgst: 33.45, sgst: 33.45, total: 676.9, rates: [18, 5], lineTaxes: [50.4, 16.5] }
    },
    {
      id: 1002,
      coupon: 'SAVE10',
      items: [
        { id: 1, sku: 'GRN-001', name: 'Rice', hsn: '1006', price: 640, qty: 1 },
        { id: 4, sku: 'OIL-001', name: 'Sunflower oil', hsn: '1512', price: 190, qty: 2 }
      ],
      expected: { subtotal: 1020, discount: 102, tax: 45.9, cgst: 22.95, sgst: 22.95, total: 963.9, rates: [5, 5], lineTaxes: [28.8, 17.1] }
    },
    {
      id: 1004,
      coupon: 'SAVE10',
      items: [{ id: 5, sku: 'OIL-002', name: 'Groundnut oil', hsn: '1508', price: 1120, qty: 2 }],
      expected: { subtotal: 2240, discount: 150, tax: 104.5, cgst: 52.25, sgst: 52.25, total: 2194.5, rates: [5], lineTaxes: [104.5] }
    },
    {
      id: 1007,
      coupon: '',
      items: [
        { id: 6, sku: 'DRY-001', name: 'Ghee', hsn: '0405', price: 450, qty: 2 },
        { id: 4, sku: 'OIL-001', name: 'Sunflower oil', hsn: '1512', price: 190, qty: 2 }
      ],
      expected: { subtotal: 1280, discount: 0, tax: 127, cgst: 63.5, sgst: 63.5, total: 1407, rates: [12, 5], lineTaxes: [108, 19] }
    },
    {
      id: 1008,
      coupon: '',
      items: [
        { id: 8, sku: 'BEV-001', name: 'Tea', hsn: '0902', price: 140, qty: 1 },
        { id: 12, sku: 'BEV-003', name: 'Kokum concentrate', hsn: '2106', price: 180, qty: 2 }
      ],
      expected: { subtotal: 500, discount: 0, tax: 90, cgst: 45, sgst: 45, total: 590, rates: [18, 18], lineTaxes: [25.2, 64.8] }
    }
  ];

  cases.forEach(({ id, coupon, items, expected }) => {
    const figures = invoice.computeInvoiceFigures(order({ id, coupon, items }));
    assert.deepEqual({
      subtotal: figures.subtotal,
      discount: figures.discount,
      tax: figures.tax,
      cgst: figures.cgst,
      sgst: figures.sgst,
      total: figures.total,
      rates: figures.rows.map((row) => row.gstPercent),
      lineTaxes: figures.rows.map((row) => row.lineTax)
    }, expected, `order #${id}`);
  });
});

test('invoice uses the same HSN GST rate and totals as order pricing when gstRate is absent', () => {
  const item = order().items[0];
  const orderTotals = pricing.computeTotals([item], '');
  const invoiceFigures = invoice.computeInvoiceFigures(order());

  assert.equal(tax.getRateForItem(item), 0.05);
  assert.equal(orderTotals.tax, 5);
  assert.equal(orderTotals.cgst, 2.5);
  assert.equal(orderTotals.sgst, 2.5);
  assert.equal(orderTotals.total, 105);

  assert.equal(invoiceFigures.tax, 5);
  assert.equal(invoiceFigures.cgst, 2.5);
  assert.equal(invoiceFigures.sgst, 2.5);
  assert.equal(invoiceFigures.total, 105);
  assert.equal(invoiceFigures.rows[0].gstPercent, 5);
  assert.equal(invoiceFigures.rows[0].lineTax, 5);
});

test('invoice renders matching GST and total without a false reconciliation warning', () => {
  const html = invoice.render(order());

  assert.match(html, /5%/);
  assert.match(html, /₹5\.00/);
  assert.match(html, /CGST \+ SGST \(Total GST\)<\/td><td class="r">₹5\.00/);
  assert.match(html, /Invoice Total<\/td><td class="r">₹105\.00/);
  assert.doesNotMatch(html, /Accountant Reconciliation Notice/);
});

test('invoice apportions coupon discount before applying line GST like order pricing', () => {
  const item = { id: 1, name: 'Rice', hsn: '1006', price: 100, qty: 1 };
  const orderTotals = pricing.computeTotals([item], 'WELCOME');
  const invoiceFigures = invoice.computeInvoiceFigures(order({
    coupon: 'WELCOME',
    discount: orderTotals.discount,
    tax: orderTotals.tax,
    total: orderTotals.total
  }));

  assert.equal(orderTotals.discount, 5);
  assert.equal(orderTotals.tax, 4.75);
  assert.equal(orderTotals.total, 99.75);

  assert.equal(invoiceFigures.tax, 4.75);
  assert.equal(invoiceFigures.discount, 5);
  assert.equal(invoiceFigures.total, 99.75);
  assert.equal(invoiceFigures.rows[0].lineDiscount, 5);
});

test('GST reconciliation reports matching active invoice figures and skips cancelled orders', () => {
  const activeOrder = order();
  const cancelledOrder = order({
    id: 43,
    status: 'cancelled',
    total: 999,
    tax: 999
  });

  const result = reports.getGstReconciliation({
    orders: [activeOrder, cancelledOrder],
    products: [],
    customers: []
  });

  assert.equal(result.totalChecked, 1);
  assert.equal(result.mismatchCount, 0);
  assert.equal(result.totalDelta, 0);
  assert.equal(result.rows[0].orderId, 42);
  assert.equal(result.rows[0].ledgerTax, 5);
  assert.equal(result.rows[0].invoiceTax, 5);
  assert.equal(result.rows[0].ledgerTotal, 105);
  assert.equal(result.rows[0].invoiceTotal, 105);
  assert.equal(result.rows[0].delta, 0);
  assert.equal(result.rows[0].matched, true);
});

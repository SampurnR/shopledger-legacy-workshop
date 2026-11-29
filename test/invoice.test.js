'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');

const invoice = require('../lib/invoice');
const pricing = require('../lib/pricing');
const reports = require('../lib/reports');

const mixedRateOrder = {
  id: 101,
  date: '15/03/2022',
  customer: 'Test Customer',
  status: 'completed',
  items: [
    { id: 1, sku: 'RICE', name: 'Rice', hsn: '1006', price: 500, qty: 2 },
    { id: 2, sku: 'GHEE', name: 'Ghee', hsn: '0405', price: 1000, qty: 1 }
  ],
  coupon: 'SAVE10',
  subtotal: 2000,
  discount: 150,
  tax: 157.25,
  total: 2007.25
};

test('checkout caps SAVE10, allocates it across mixed HSN slabs, and splits GST', () => {
  const { lines, ...summary } = pricing.computeTotals(mixedRateOrder.items, mixedRateOrder.coupon);

  assert.deepEqual(summary, {
    subtotal: 2000, discount: 150, taxable: 1850, tax: 157.25,
    cgst: 78.63, sgst: 78.62, total: 2007.25
  });
  assert.deepEqual(
    lines.map(({ gstPercent, discount, taxable, tax }) => ({ gstPercent, discount, taxable, tax })),
    [
      { gstPercent: 5, discount: 75, taxable: 925, tax: 46.25 },
      { gstPercent: 12, discount: 75, taxable: 925, tax: 111 }
    ]
  );
});

test('invoice matches the amount billed and the GST breakdown on a mixed-rate checkout', () => {
  const printed = invoice.computeInvoiceFigures(mixedRateOrder);

  assert.equal(printed.total, mixedRateOrder.total);
  assert.equal(printed.subtotal, mixedRateOrder.subtotal);
  assert.equal(printed.discount, mixedRateOrder.discount);
  assert.equal(printed.tax, mixedRateOrder.tax);
  assert.deepEqual([printed.cgst, printed.sgst], [78.63, 78.62]);
  assert.deepEqual(
    printed.rows.map(({ hsn, gstPercent, line, lineTax }) => ({ hsn, gstPercent, line, lineTax })),
    [
      { hsn: '1006', gstPercent: 5, line: 1000, lineTax: 46.25 },
      { hsn: '0405', gstPercent: 12, line: 1000, lineTax: 111 }
    ]
  );
});

test('invoice uses the checkout interpretation of whole, fractional, and zero GST rates', () => {
  const items = [5, 0.12, 0].map(gstRate => ({ price: 100, qty: 1, gstRate }));
  const billed = pricing.computeTotals(items, '');
  const printed = invoice.computeInvoiceFigures({ items });

  assert.deepEqual(billed.lines.map(line => line.tax), [5, 12, 0]);
  assert.deepEqual(printed.rows.map(row => row.gstPercent), [5, 12, 0]);
  assert.deepEqual(printed.rows.map(row => row.lineTax), [5, 12, 0]);
  assert.equal(billed.total, 317);
  assert.equal(printed.total, 317);
});

test('invoice calculates GST after applying a flat coupon', () => {
  const items = [{ price: 500, qty: 1, hsn: '0902' }];
  const billed = pricing.computeTotals(items, 'FLAT50');
  const printed = invoice.computeInvoiceFigures({ items, coupon: 'FLAT50' });

  assert.deepEqual([billed.discount, billed.tax, billed.total], [50, 81, 531]);
  assert.deepEqual([printed.discount, printed.tax, printed.total], [50, 81, 531]);
});

test('invoice sums the rounded line GST used at checkout', () => {
  const items = [
    { price: 0.03, qty: 1 },
    { price: 0.03, qty: 1 }
  ];
  const billed = pricing.computeTotals(items, '');
  const printed = invoice.computeInvoiceFigures({ items });

  assert.deepEqual(printed.rows.map(row => row.lineTax), [0.01, 0.01]);
  assert.deepEqual([billed.tax, billed.total], [0.02, 0.08]);
  assert.deepEqual([printed.tax, printed.cgst, printed.sgst, printed.total], [0.02, 0.01, 0.01, 0.08]);
});

test('printable invoice shows the checkout total and line GST without a reconciliation warning', () => {
  const html = invoice.render(mixedRateOrder);

  assert.match(html, /<td class="r">5%<\/td><td class="r">₹46\.25<\/td>/);
  assert.match(html, /<td class="r">12%<\/td><td class="r">₹111\.00<\/td>/);
  assert.match(html, /CGST \+ SGST \(Total GST\)<\/td><td class="r">₹157\.25/);
  assert.match(html, /Invoice Total<\/td><td class="r">₹2007\.25/);
  assert.doesNotMatch(html, /Accountant Reconciliation Notice/);
});

test('printable invoice retains its warning when the saved total differs from the checkout calculation', () => {
  const html = invoice.render({ ...mixedRateOrder, total: 2000 });

  assert.match(html, /Invoice computed total \(₹2007\.25\) differs from Order Ledger recorded total \(₹2000\.00\) by \+₹7\.25/);
});

test('CURRENT BEHAVIOUR: reconciliation flags tax-only differences while the invoice banner checks total only', () => {
  const matchingOrder = {
    id: 102,
    items: [{ name: 'Tea', hsn: '0902', price: 100, qty: 1 }],
    subtotal: 100,
    discount: 0,
    tax: 18,
    total: 118
  };
  const taxOnlyMismatch = { ...matchingOrder, id: 103, tax: 17.99 };
  const cancelledOrder = { ...mixedRateOrder, id: 104, status: 'cancelled' };
  const db = { orders: [mixedRateOrder, matchingOrder, taxOnlyMismatch, cancelledOrder] };

  const { rows, ...summary } = reports.getGstReconciliation(db);

  assert.deepEqual(summary, { totalChecked: 3, mismatchCount: 1, totalDelta: 0 });
  assert.deepEqual(
    rows.map(({ orderId, ledgerTax, invoiceTax, ledgerTotal, invoiceTotal, delta, matched }) =>
      [orderId, ledgerTax, invoiceTax, ledgerTotal, invoiceTotal, delta, matched]),
    [
      [101, 157.25, 157.25, 2007.25, 2007.25, 0, true],
      [102, 18, 18, 118, 118, 0, true],
      [103, 17.99, 18, 118, 118, 0, false]
    ]
  );
  assert.doesNotMatch(invoice.render(taxOnlyMismatch), /Accountant Reconciliation Notice/);
});

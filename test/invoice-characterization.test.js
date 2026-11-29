var test = require('node:test');
var assert = require('node:assert/strict');

var invoice = require('../lib/invoice');
var pricing = require('../lib/pricing');
var reports = require('../lib/reports');

function mixedHsnItems() {
  return [
    { id: 1, name: 'Rice', sku: 'RICE-1', hsn: '1006', price: 600, qty: 1 },
    { id: 2, name: 'Ghee', sku: 'GHEE-1', hsn: '0405', price: 500, qty: 1 }
  ];
}

function billedOrder(items, coupon) {
  var totals = pricing.computeTotals(items, coupon);
  return {
    id: 101,
    date: '2026-11-29',
    customer: 'Test Customer',
    status: 'completed',
    items: items,
    coupon: coupon || '',
    subtotal: totals.subtotal,
    discount: totals.discount,
    tax: totals.tax,
    total: totals.total
  };
}

test('pricing records the billed total from HSN GST after SAVE10', function () {
  var totals = pricing.computeTotals(mixedHsnItems(), 'SAVE10');

  assert.deepEqual(totals, {
    subtotal: 1100,
    discount: 110,
    taxable: 990,
    tax: 81,
    cgst: 40.5,
    sgst: 40.5,
    total: 1071,
    lines: [
      { id: 1, name: 'Rice', hsn: '1006', gstPercent: 5, gross: 600, discount: 60, taxable: 540, tax: 27, net: 567 },
      { id: 2, name: 'Ghee', hsn: '0405', gstPercent: 12, gross: 500, discount: 50, taxable: 450, tax: 54, net: 504 }
    ]
  });
});

test('invoice matches the billed HSN GST breakdown and total after SAVE10', function () {
  var order = billedOrder(mixedHsnItems(), 'SAVE10');
  var figures = invoice.computeInvoiceFigures(order);

  assert.equal(figures.subtotal, order.subtotal);
  assert.equal(figures.discount, order.discount);
  assert.equal(figures.tax, order.tax);
  assert.equal(figures.cgst, 40.5);
  assert.equal(figures.sgst, 40.5);
  assert.equal(figures.total, order.total);
  assert.deepEqual(figures.rows.map(function (row) { return row.gstPercent; }), [5, 12]);
  assert.deepEqual(figures.rows.map(function (row) { return row.lineTax; }), [27, 54]);
});

test('invoice uses HSN GST slabs when line items omit gstRate', function () {
  var figures = invoice.computeInvoiceFigures(billedOrder(mixedHsnItems(), ''));

  assert.equal(figures.tax, 90);
  assert.deepEqual(figures.rows.map(function (row) { return row.gstPercent; }), [5, 12]);
  assert.deepEqual(figures.rows.map(function (row) { return row.lineTax; }), [30, 60]);
  assert.equal(figures.total, 1190);
});

test('invoice applies SAVE10 to the billed subtotal before GST', function () {
  var order = billedOrder(mixedHsnItems(), 'SAVE10');
  var figures = invoice.computeInvoiceFigures(order);

  assert.equal(order.discount, 110);
  assert.equal(order.tax, 81);
  assert.equal(order.total, 1071);
  assert.equal(figures.discount, 110);
  assert.equal(figures.tax, 81);
  assert.equal(figures.total, 1071);
});

test('reconciliation reports no delta when invoice matches an in-memory billed order', function () {
  var order = billedOrder(mixedHsnItems(), 'SAVE10');
  var reconciliation = reports.getGstReconciliation({ orders: [order] });

  assert.deepEqual(reconciliation, {
    totalChecked: 1,
    mismatchCount: 0,
    totalDelta: 0,
    rows: [
      {
        orderId: 101,
        date: '2026-11-29',
        customer: 'Test Customer',
        coupon: 'SAVE10',
        ledgerSubtotal: 1100,
        ledgerDiscount: 110,
        ledgerTax: 81,
        ledgerTotal: 1071,
        invoiceDiscount: 110,
        invoiceTax: 81,
        invoiceTotal: 1071,
        delta: 0,
        matched: true
      }
    ]
  });
});

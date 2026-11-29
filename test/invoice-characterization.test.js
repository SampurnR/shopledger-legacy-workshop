'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var invoice = require('../lib/invoice');
var orders = require('../lib/orders');
var pricing = require('../lib/pricing');
var reports = require('../lib/reports');
var tax = require('../lib/tax');

function createInMemoryOrder(items, coupon) {
  var totals = pricing.computeTotals(items, coupon || '');
  var db = {
    nextOrderId: 9001,
    orders: []
  };

  var order = orders.add(db, {
    id: 9001,
    date: '2026-11-29',
    customer: 'Characterization Customer',
    items: items,
    coupon: coupon || '',
    subtotal: totals.subtotal,
    discount: totals.discount,
    tax: totals.tax,
    total: totals.total
  });

  return { db: db, order: order, checkout: totals };
}

test('invoice matches checkout HSN tax and billed total', function () {
  var result = createInMemoryOrder([
    { id: 1, name: 'Rice', sku: 'RICE', hsn: '1006', price: 100, qty: 2 }
  ]);
  var figures = invoice.computeInvoiceFigures(result.order);
  var reconciliation = reports.getGstReconciliation(result.db);
  var html = invoice.render(result.order);

  assert.deepEqual(
    { tax: result.checkout.tax, total: result.checkout.total },
    { tax: 10, total: 210 }
  );
  assert.deepEqual(
    { tax: figures.tax, total: figures.total, rowGstPercent: figures.rows[0].gstPercent },
    { tax: 10, total: 210, rowGstPercent: 5 }
  );
  assert.equal(result.order.total, 210);
  assert.equal(reconciliation.mismatchCount, 0);
  assert.equal(reconciliation.totalDelta, 0);
  assert.equal(reconciliation.rows[0].delta, 0);

  // The invoice renders the same CGST/SGST split used by checkout.
  assert.equal(figures.cgst, 5);
  assert.equal(figures.sgst, 5);
  assert.ok(html.includes('<tr><td>CGST</td><td class="r">₹5.00</td></tr>'));
  assert.ok(html.includes('<tr><td>SGST</td><td class="r">₹5.00</td></tr>'));
});

test('invoice applies flat coupon before calculating GST, matching checkout', function () {
  var result = createInMemoryOrder([
    { id: 2, name: 'Packaged item', sku: 'PACK', hsn: '2106', gstRate: 18, price: 500, qty: 1 }
  ], 'FLAT50');
  var figures = invoice.computeInvoiceFigures(result.order);

  assert.deepEqual(
    { discount: result.checkout.discount, tax: result.checkout.tax, total: result.checkout.total },
    { discount: 50, tax: 81, total: 531 }
  );
  assert.deepEqual(
    { discount: figures.discount, tax: figures.tax, total: figures.total },
    { discount: 50, tax: 81, total: 531 }
  );
});

test('invoice interprets decimal gstRate consistently with checkout', function () {
  var item = { id: 3, name: 'Item', hsn: '0713', gstRate: 0.05, price: 100, qty: 1 };
  var checkout = pricing.computeTotals([item], '');
  var figures = invoice.computeInvoiceFigures({ items: [item] });

  assert.equal(tax.getRateForItem(item), 0.05);
  assert.equal(checkout.tax, 5);
  assert.equal(figures.rows[0].gstPercent, 5);
  assert.equal(figures.tax, 5);
});

test('invoice line GST amounts add up to aggregate GST', function () {
  var figures = invoice.computeInvoiceFigures({
    items: [
      { name: 'First', gstRate: 20, price: 0.025, qty: 1 },
      { name: 'Second', gstRate: 20, price: 0.025, qty: 1 }
    ]
  });

  assert.deepEqual(figures.rows.map(function (row) { return row.lineTax; }), [0.01, 0.01]);
  assert.equal(figures.rows.reduce(function (sum, row) { return sum + row.lineTax; }, 0), 0.02);
  assert.equal(figures.tax, 0.02);
});

var test = require('node:test');
var assert = require('node:assert/strict');

var invoice = require('../lib/invoice');
var pricing = require('../lib/pricing');
var reports = require('../lib/reports');

test('invoice figures match the HSN GST rate and totals used for billing', function () {
  var items = [{ id: 1, name: 'Rice', sku: 'RICE-1', hsn: '1006', price: 100, qty: 1 }];
  var billed = pricing.computeTotals(items, '');
  var invoiceFigures = invoice.computeInvoiceFigures({ items: items, coupon: '' });

  assert.equal(invoiceFigures.rows[0].gstPercent, billed.lines[0].gstPercent);
  assert.equal(invoiceFigures.rows[0].lineTax, billed.lines[0].tax);
  assert.equal(invoiceFigures.tax, billed.tax);
  assert.equal(invoiceFigures.total, billed.total);
});

test('GST reconciliation matches stored billed figures for an HSN-taxed order', function () {
  var items = [{ id: 1, name: 'Rice', sku: 'RICE-1', hsn: '1006', price: 100, qty: 1 }];
  var billed = pricing.computeTotals(items, '');
  var db = {
    orders: [{
      id: 42,
      date: '2026-11-29',
      customer: 'In-memory customer',
      items: items,
      coupon: '',
      subtotal: billed.subtotal,
      discount: billed.discount,
      tax: billed.tax,
      total: billed.total
    }]
  };

  var reconciliation = reports.getGstReconciliation(db);

  assert.equal(reconciliation.totalChecked, 1);
  assert.equal(reconciliation.mismatchCount, 0);
  assert.equal(reconciliation.totalDelta, 0);
  assert.deepEqual(reconciliation.rows[0], {
    orderId: 42,
    date: '2026-11-29',
    customer: 'In-memory customer',
    coupon: '',
    ledgerSubtotal: 100,
    ledgerDiscount: 0,
    ledgerTax: 5,
    ledgerTotal: 105,
    invoiceDiscount: 0,
    invoiceTax: 5,
    invoiceTotal: 105,
    delta: 0,
    matched: true
  });
});

test('invoice applies the billing coupon cap and post-discount GST calculation', function () {
  var items = [{ id: 2, name: 'Goods', price: 2000, qty: 1 }];
  var billed = pricing.computeTotals(items, 'SAVE10');
  var invoiceFigures = invoice.computeInvoiceFigures({ items: items, coupon: 'SAVE10' });

  assert.equal(billed.discount, 150);
  assert.equal(billed.tax, 333);
  assert.equal(billed.total, 2183);
  assert.equal(invoiceFigures.discount, billed.discount);
  assert.equal(invoiceFigures.rows[0].lineTax, billed.lines[0].tax);
  assert.equal(invoiceFigures.tax, billed.tax);
  assert.equal(invoiceFigures.cgst, billed.cgst);
  assert.equal(invoiceFigures.sgst, billed.sgst);
  assert.equal(invoiceFigures.total, billed.total);
});

test('rendered invoice shows billed HSN GST and total without a mismatch notice', function () {
  var order = {
    id: 43,
    date: '2026-11-29',
    status: 'completed',
    customer: 'In-memory customer',
    paymentMode: 'cash',
    // This mirrors order lines created by routes/orders.js, which stores HSN
    // but not an explicit gstRate.
    items: [{ id: 3, name: 'Sample item', sku: 'SAMPLE-1', hsn: '1006', price: 100, qty: 1 }],
    coupon: '',
    total: 105
  };
  var figures = invoice.computeInvoiceFigures(order);
  var html = invoice.render(order);

  assert.equal(figures.cgst, 2.5);
  assert.equal(figures.sgst, 2.5);
  assert.equal(figures.total, 105);
  assert.match(html, /GST Amt/);
  assert.match(html, /5%<\/td><td class="r">[^<]*5\.00<\/td>/);
  assert.match(html, /CGST \+ SGST \(Total GST\)<\/td><td class="r">[^<]*5\.00<\/td>/);
  assert.match(html, /Invoice Total<\/td><td class="r">[^<]*105\.00<\/td>/);
  assert.doesNotMatch(html, /Accountant Reconciliation Notice/);
});

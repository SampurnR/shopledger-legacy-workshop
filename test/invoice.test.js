var assert = require('assert');
var config = require('../config');
var pricing = require('../lib/pricing');
var invoice = require('../lib/invoice');
var reports = require('../lib/reports');
var store = require('../lib/store');

function runTest(name, fn) {
  fn();
  console.log('PASS: ' + name);
}

// 1. HSN-based GST calculation
runTest('HSN-based GST calculation for mixed slabs (5% and 18%)', function () {
  var items = [
    { id: 8, sku: 'BEV-001', name: 'Assam CTC Masala Chai 250g', hsn: '0902', price: 140, qty: 2 },
    { id: 2, sku: 'GRN-002', name: 'Unpolished Toor Dal 1kg', hsn: '0713', price: 165, qty: 2 }
  ];

  var totals = pricing.computeTotals(items, '');
  assert.strictEqual(totals.subtotal, 610);
  assert.strictEqual(totals.discount, 0);
  assert.strictEqual(totals.tax, 66.9);
  assert.strictEqual(totals.total, 676.9);

  var inv = invoice.computeInvoiceFigures({ items: items, coupon: '' });
  assert.strictEqual(inv.subtotal, 610);
  assert.strictEqual(inv.tax, 66.9);
  assert.strictEqual(inv.total, 676.9);
  assert.strictEqual(inv.lineBreakdownAvailable, true);
  assert.strictEqual(inv.rows[0].gstPercent, 18);
  assert.strictEqual(inv.rows[0].lineTax, 50.4);
  assert.strictEqual(inv.rows[1].gstPercent, 5);
  assert.strictEqual(inv.rows[1].lineTax, 16.5);
});

// 2. Coupon maxDiscount
runTest('Coupon maxDiscount caps discount and applies GST post-discount', function () {
  var items = [
    { id: 5, sku: 'OIL-002', name: 'Cold-Pressed Groundnut Oil 5L', hsn: '1508', price: 1120, qty: 2 }
  ];

  var totals = pricing.computeTotals(items, 'SAVE10');
  assert.strictEqual(totals.subtotal, 2240);
  assert.strictEqual(totals.discount, 150);
  assert.strictEqual(totals.taxable, 2090);
  assert.strictEqual(totals.tax, 104.5);
  assert.strictEqual(totals.total, 2194.5);

  var inv = invoice.computeInvoiceFigures({ items: items, coupon: 'SAVE10' });
  assert.strictEqual(inv.discount, 150);
  assert.strictEqual(inv.tax, 104.5);
  assert.strictEqual(inv.total, 2194.5);
});

// 3. Expired coupon on historical orders
runTest('Expired coupon on historical order preserves persisted totals', function () {
  var historicalOrder = {
    id: 9991,
    date: '01/11/2021',
    customer: 'Historical Customer',
    coupon: 'DIWALI20',
    items: [
      { id: 1, sku: 'GRN-001', name: 'Indrayani Basmati Rice 5kg', hsn: '1006', price: 640, qty: 2 }
    ],
    subtotal: 1280,
    discount: 250,
    tax: 51.5,
    total: 1081.5
  };

  var inv = invoice.computeInvoiceFigures(historicalOrder);
  assert.strictEqual(inv.isHistoricalSnapshot, true);
  assert.strictEqual(inv.subtotal, 1280);
  assert.strictEqual(inv.discount, 250);
  assert.strictEqual(inv.tax, 51.5);
  assert.strictEqual(inv.total, 1081.5);
  assert.strictEqual(inv.lineBreakdownAvailable, true);
  assert.strictEqual(inv.rows[0].lineTax, 51.5);
});

// 4. Invoice total matching order.total for all existing orders
runTest('All existing orders in db.json have zero reconciliation delta', function () {
  var db = store.read();
  var recon = reports.getGstReconciliation(db);

  assert.ok(recon.totalChecked > 0, 'Expected at least one active order in db.json');
  assert.strictEqual(recon.mismatchCount, 0);
  assert.strictEqual(recon.totalDelta, 0);

  recon.rows.forEach(function (row) {
    assert.strictEqual(row.matched, true, 'Order #' + row.orderId + ' should match');
    assert.strictEqual(row.delta, 0, 'Order #' + row.orderId + ' delta should be 0');
  });
});

// 5. Historical GST configuration changes
runTest('Historical GST slab changes preserve billed totals and mark line breakdown unavailable', function () {
  var originalSlab = config.tax.hsnSlabs['1006'];
  var historicalOrder = {
    id: 9992,
    date: '10/01/2022',
    customer: 'Legacy Slab Customer',
    coupon: '',
    items: [
      { id: 1, sku: 'GRN-001', name: 'Indrayani Basmati Rice 5kg', hsn: '1006', price: 640, qty: 1 }
    ],
    subtotal: 640,
    discount: 0,
    tax: 32,
    total: 672
  };

  try {
    config.tax.hsnSlabs['1006'] = 12;

    var inv = invoice.computeInvoiceFigures(historicalOrder);
    assert.strictEqual(inv.isHistoricalSnapshot, true);
    assert.strictEqual(inv.subtotal, 640);
    assert.strictEqual(inv.discount, 0);
    assert.strictEqual(inv.tax, 32);
    assert.strictEqual(inv.cgst, 16);
    assert.strictEqual(inv.sgst, 16);
    assert.strictEqual(inv.total, 672);
    assert.strictEqual(inv.lineBreakdownAvailable, false);
    assert.strictEqual(inv.rows[0].gstPercent, null);
    assert.strictEqual(inv.rows[0].lineTax, null);

    var html = invoice.render(historicalOrder);
    assert.ok(html.indexOf('₹672.00') !== -1, 'Rendered invoice should preserve ₹672.00 total');
    assert.ok(html.indexOf('N/A') !== -1, 'Rendered invoice should mark unavailable line GST as N/A');
    assert.ok(html.indexOf('Historical Tax Notice:') !== -1, 'Rendered invoice should explain unavailable breakdown');
  } finally {
    config.tax.hsnSlabs['1006'] = originalSlab;
  }
});

console.log('All invoice regression tests passed.');

var test = require('node:test');
var assert = require('node:assert/strict');
var pricing = require('../lib/pricing');
var invoice = require('../lib/invoice');

var items = [
  { id: 1, sku: 'RICE-1', name: 'Rice', hsn: '1006', price: 100, qty: 2 },
  { id: 2, sku: 'GHEE-1', name: 'Ghee', hsn: '0405', price: 100, qty: 1 },
  { id: 3, sku: 'TEA-1', name: 'Tea', hsn: '0902', price: 100, qty: 1 }
];

function orderWith(coupon) {
  var totals = pricing.computeTotals(items, coupon || '');
  return {
    id: 42,
    date: '29/11/2026',
    customer: 'Test customer',
    paymentMode: 'cash',
    status: 'completed',
    items: items,
    coupon: coupon || '',
    subtotal: totals.subtotal,
    discount: totals.discount,
    tax: totals.tax,
    total: totals.total
  };
}

test('pricing applies configured HSN GST slabs to line items', function () {
  var totals = pricing.computeTotals(items, '');
  assert.deepEqual(totals.lines.map(function (line) { return line.gstPercent; }), [5, 12, 18]);
  assert.deepEqual(totals.lines.map(function (line) { return line.tax; }), [10, 12, 18]);
  assert.equal(totals.subtotal, 400);
  assert.equal(totals.tax, 40);
  assert.equal(totals.total, 440);
});

test('pricing splits GST into matching CGST and SGST amounts', function () {
  var totals = pricing.computeTotals(items, '');
  assert.equal(totals.cgst, 20);
  assert.equal(totals.sgst, 20);
  assert.equal(totals.cgst + totals.sgst, totals.tax);
});

test('pricing applies coupon discount before calculating line GST', function () {
  var totals = pricing.computeTotals(items, 'WELCOME');
  assert.equal(totals.discount, 20);
  assert.deepEqual(totals.lines.map(function (line) { return line.discount; }), [10, 5, 5]);
  assert.deepEqual(totals.lines.map(function (line) { return line.tax; }), [9.5, 11.4, 17.1]);
  assert.equal(totals.tax, 38);
  assert.equal(totals.total, 418);
});

test('invoice figures match the billed pricing figures and line breakdown', function () {
  [''].concat(['WELCOME']).forEach(function (coupon) {
    var order = orderWith(coupon);
    var billed = pricing.computeTotals(order.items, order.coupon);
    var figures = invoice.computeInvoiceFigures(order);

    assert.equal(figures.subtotal, order.subtotal);
    assert.equal(figures.discount, order.discount);
    assert.equal(figures.tax, order.tax);
    assert.equal(figures.cgst, billed.cgst);
    assert.equal(figures.sgst, billed.sgst);
    assert.equal(figures.total, order.total);
    assert.deepEqual(figures.rows.map(function (row) {
      return [row.gstPercent, row.line, row.discount, row.taxable, row.lineTax, row.net];
    }), billed.lines.map(function (line) {
      return [line.gstPercent, line.gross, line.discount, line.taxable, line.tax, line.net];
    }));
  });
});

test('rendered invoice shows the billed CGST and SGST split without a mismatch warning', function () {
  var order = orderWith('WELCOME');
  var html = invoice.render(order);
  assert.match(html, /CGST<\/td><td class="r">₹19\.00/);
  assert.match(html, /SGST<\/td><td class="r">₹19\.00/);
  assert.match(html, /Invoice Total<\/td><td class="r">₹418\.00/);
  assert.doesNotMatch(html, /Accountant Reconciliation Notice/);
});

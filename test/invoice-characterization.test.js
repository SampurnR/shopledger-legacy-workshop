var test = require('node:test');
var assert = require('node:assert/strict');
var pricing = require('../lib/pricing');
var invoice = require('../lib/invoice');
var coupons = require('../lib/coupons');
var tax = require('../lib/tax');

function mixedItems() {
  return [
    { id: 1, name: 'Rice', hsn: '1006', price: 400, qty: 1 },
    { id: 2, name: 'Ghee', hsn: '0405', price: 200, qty: 1 }
  ];
}

test('billing apportions a valid coupon before applying each HSN slab', function () {
  var result = pricing.computeTotals(mixedItems(), ' save10 ');
  assert.deepEqual([result.subtotal, result.discount, result.taxable, result.tax, result.cgst, result.sgst, result.total],
    [600, 60, 540, 39.6, 19.8, 19.8, 579.6]);
  assert.deepEqual(result.lines.map(function (line) {
    return [line.gstPercent, line.gross, line.discount, line.taxable, line.tax, line.net];
  }), [[5, 400, 40, 360, 18, 378], [12, 200, 20, 180, 21.6, 201.6]]);
});

test('invoice uses billing coupon caps, validation and normalization', function () {
  var items = [{ name: 'Rice', hsn: '1006', price: 3000, qty: 1 }];
  assert.equal(invoice.computeInvoiceFigures({ items: items, coupon: 'SAVE10' }).discount, 150);
  var small = [{ name: 'Item', price: 100, qty: 1 }];
  assert.equal(coupons.validate('SAVE10', 100).valid, false);
  assert.equal(invoice.computeInvoiceFigures({ items: small, coupon: 'SAVE10' }).discount, 0);
  assert.equal(coupons.validate('DIWALI20', 100).valid, false);
  assert.equal(invoice.computeInvoiceFigures({ items: small, coupon: 'DIWALI20' }).discount, 0);
  assert.equal(invoice.computeInvoiceFigures({ items: small, coupon: ' welcome ' }).discount, 5);
  assert.equal(invoice.computeInvoiceFigures({ items: small, coupon: 'FLAT50' }).total, 118);
});

test('invoice uses the same explicit and fallback GST rates as billing', function () {
  var items = [
    { name: 'Fraction', price: 100, qty: 1, gstRate: 0.05 },
    { name: 'Zero', price: 100, qty: 1, gstRate: 0 }
  ];
  var printed = invoice.computeInvoiceFigures({ items: items });
  assert.deepEqual(printed.rows.map(function (row) { return [row.gstPercent, row.lineTax]; }), [[5, 5], [0, 0]]);
  assert.equal(printed.total, 205);
  assert.equal(tax.getRateForItem({ hsn: 'unknown' }), 0.18);
});

test('CURRENT BEHAVIOUR: independent line discounts can differ from billing taxable value', function () {
  var items = ['A', 'B', 'C'].map(function (name) {
    return { name: name, price: 0.05, qty: 1, gstRate: 5 };
  });
  var billed = pricing.computeTotals(items, 'WELCOME');
  var printed = invoice.computeInvoiceFigures({ items: items, coupon: 'WELCOME' });
  assert.deepEqual([billed.discount, billed.taxable, billed.tax, billed.total], [0.01, 0.14, 0, 0.14]);
  assert.equal(billed.lines.reduce(function (sum, line) { return sum + line.discount; }, 0), 0);
  assert.deepEqual(printed.rows.map(function (row) { return row.lineTax; }), [0, 0, 0]);
  assert.deepEqual([printed.tax, printed.cgst, printed.sgst, printed.total], [0, 0, 0, 0.14]);
  assert.deepEqual(tax.splitCgstSgst(0.01), { cgst: 0.01, sgst: 0 });
});

test('order and invoice endpoints reconcile totals and GST', async function (t) {
  var store = require('../lib/store');
  var originals = { read: store.read, write: store.write, appendAudit: store.appendAudit };
  var db = {
    nextOrderId: 1,
    products: [
      { id: 1, sku: 'R', name: 'Rice', hsn: '1006', price: 400, stock: 10 },
      { id: 2, sku: 'G', name: 'Ghee', hsn: '0405', price: 200, stock: 10 }
    ],
    orders: [], customers: [{ id: 1, name: 'Customer', creditLimit: 1000, totalBilled: 0 }]
  };
  store.read = function () { return db; };
  store.write = function () {};
  store.appendAudit = function () {};
  t.after(function () {
    store.read = originals.read;
    store.write = originals.write;
    store.appendAudit = originals.appendAudit;
  });
  var server = require('../server').listen(0, '127.0.0.1');
  t.after(function () { return new Promise(function (resolve) { server.close(resolve); }); });
  await new Promise(function (resolve) { server.once('listening', resolve); });
  var base = 'http://127.0.0.1:' + server.address().port;
  var response = await fetch(base + '/api/orders', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ items: [{ id: 1, qty: 1 }, { id: 2, qty: 1 }], coupon: ' save10 ', paymentMode: 'khata', customerId: 1 })
  });
  assert.equal(response.status, 201);
  var order = await response.json();
  assert.deepEqual([order.coupon, order.subtotal, order.discount, order.tax, order.total], ['SAVE10', 600, 60, 39.6, 579.6]);
  assert.equal(db.customers[0].totalBilled, 579.6);
  assert.deepEqual(db.products.map(function (p) { return p.stock; }), [9, 9]);
  response = await fetch(base + '/orders/' + order.id + '/invoice');
  assert.equal(response.status, 200);
  var html = await response.text();
  assert.match(html, /CGST \+ SGST \(Total GST\)<\/td><td class="r">₹39\.60/);
  assert.match(html, /Invoice Total<\/td><td class="r">₹579\.60/);
  assert.doesNotMatch(html, /Accountant Reconciliation Notice/);
  response = await fetch(base + '/orders/999/invoice');
  assert.equal(response.status, 404);
  assert.equal(await response.text(), 'Order not found');
  response = await fetch(base + '/api/orders', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ items: [{ id: 1, qty: 1 }], coupon: 'NOTREAL' })
  });
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: 'Invalid coupon code: NOTREAL' });
  assert.equal(db.orders.length, 1);
});

test('invoice figures reconcile with the billed mixed-slab order', function () {
  var items = mixedItems();
  var billed = pricing.computeTotals(items, 'SAVE10');
  var printed = invoice.computeInvoiceFigures({ items: items, coupon: 'SAVE10', total: billed.total });
  assert.deepEqual([printed.subtotal, printed.discount, printed.tax, printed.cgst, printed.sgst, printed.total],
    [600, 60, 39.6, 19.8, 19.8, 579.6]);
  assert.deepEqual(printed.rows.map(function (row) { return [row.gstPercent, row.lineTax]; }), [[5, 18], [12, 21.6]]);
});

test('invoice retains the reconciliation notice when stored order total differs', function () {
  var html = invoice.render({ id: 1, items: mixedItems(), coupon: 'SAVE10', total: 570 });
  assert.match(html, /Invoice computed total \(₹579\.60\) differs from Order Ledger recorded total \(₹570\.00\) by \+₹9\.60/);
});

test('invoice preserves the recorded discount after a coupon is deactivated', function () {
  var config = require('../config');
  var items = [{ name: 'Item', price: 300, qty: 1 }];
  var billed = pricing.computeTotals(items, 'FLAT50');
  var previous = config.coupons.FLAT50.active;
  try {
    config.coupons.FLAT50.active = false;
    var printed = invoice.computeInvoiceFigures({ items: items, coupon: 'FLAT50', discount: billed.discount, total: billed.total });
    assert.deepEqual([printed.discount, printed.tax, printed.total], [50, 45, 295]);
  } finally {
    config.coupons.FLAT50.active = previous;
  }
});

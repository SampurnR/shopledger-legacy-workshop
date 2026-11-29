// Run with: node --test
// Fixed invoice cases are regression checks; remaining defects say CURRENT BEHAVIOUR.
// All fixtures are synthetic and in memory. Do not import store.js or server.js.
var test = require('node:test');
var assert = require('node:assert/strict');
var pricing = require('../lib/pricing');
var tax = require('../lib/tax');
var coupons = require('../lib/coupons');
var invoice = require('../lib/invoice');
var orders = require('../lib/orders');
var reports = require('../lib/reports');

function item(id, price, hsn, extra) {
  return Object.assign({
    id: id, sku: 'TEST-' + id, name: 'Test item ' + id,
    price: price, qty: 1, hsn: hsn
  }, extra);
}

// Mirrors the fields handed to orders.add by routes/orders.js, without HTTP or I/O.
function billedOrder(items, code) {
  var totals = pricing.computeTotals(items, code || '');
  return orders.add({ nextOrderId: 1, orders: [] }, {
    date: '01/04/2026', customer: 'Test customer', items: items,
    coupon: code || '', subtotal: totals.subtotal, discount: totals.discount,
    tax: totals.tax, total: totals.total
  });
}

function figures(result) {
  return {
    subtotal: result.subtotal, discount: result.discount, tax: result.tax,
    cgst: result.cgst, sgst: result.sgst, total: result.total
  };
}

test('billing applies mixed HSN slabs and splits the resulting GST', function () {
  var result = pricing.computeTotals([
    item(1, 100, '1006'), item(2, 100, '0405'), item(3, 100, '0902')
  ], '');
  assert.deepEqual(figures(result), {
    subtotal: 300, discount: 0, tax: 35, cgst: 17.5, sgst: 17.5, total: 335
  });
  assert.deepEqual(result.lines.map(function (line) {
    return [line.gstPercent, line.tax, line.net];
  }), [[5, 5, 105], [12, 12, 112], [18, 18, 118]]);
});

test('billing apportions SAVE10 before taxing each line', function () {
  var result = pricing.computeTotals([
    item(1, 400, '1006'), item(2, 100, '0405')
  ], 'SAVE10');
  assert.deepEqual(figures(result), {
    subtotal: 500, discount: 50, tax: 28.8, cgst: 14.4, sgst: 14.4, total: 478.8
  });
  assert.deepEqual(result.lines.map(function (line) {
    return [line.discount, line.taxable, line.tax];
  }), [[40, 360, 18], [10, 90, 10.8]]);
});

test('invoice uses the same mixed HSN slabs as billing', function () {
  var order = billedOrder([
    item(1, 100, '1006'), item(2, 100, '0405'), item(3, 100, '0902')
  ]);
  var result = invoice.computeInvoiceFigures(order);
  assert.equal(order.total, 335);
  assert.equal(order.tax, 35);
  assert.deepEqual(figures(result), {
    subtotal: 300, discount: 0, tax: 35, cgst: 17.5, sgst: 17.5, total: 335
  });
  assert.deepEqual(result.rows.map(function (row) {
    return [row.gstPercent, row.lineTax];
  }), [[5, 5], [12, 12], [18, 18]]);
});

test('18% billing and invoice agree without a coupon', function () {
  var order = billedOrder([item(1, 100, '0902', { qty: 2 })]);
  assert.deepEqual(figures(invoice.computeInvoiceFigures(order)), {
    subtotal: 200, discount: 0, tax: 36, cgst: 18, sgst: 18, total: 236
  });
  assert.equal(order.total, 236);
  assert.equal(order.tax, 36);
  assert.doesNotMatch(invoice.render(order), /Accountant Reconciliation Notice:/);
});

test('SAVE10 invoice GST and discount match billing as well as the total', function () {
  var order = billedOrder([item(1, 500, '0902')], 'SAVE10');
  assert.deepEqual([order.discount, order.tax, order.total], [50, 81, 531]);
  assert.deepEqual(figures(invoice.computeInvoiceFigures(order)), {
    subtotal: 500, discount: 50, tax: 81, cgst: 40.5, sgst: 40.5, total: 531
  });
});

test('invoice respects the SAVE10 maximum discount', function () {
  var order = billedOrder([item(1, 2000, '0902')], 'SAVE10');
  assert.deepEqual([order.discount, order.tax, order.total], [150, 333, 2183]);
  assert.deepEqual(figures(invoice.computeInvoiceFigures(order)), {
    subtotal: 2000, discount: 150, tax: 333, cgst: 166.5, sgst: 166.5, total: 2183
  });
});

test('FLAT50 invoice GST uses the discounted subtotal', function () {
  var order = billedOrder([item(1, 500, '0902')], 'FLAT50');
  assert.deepEqual([order.discount, order.tax, order.total], [50, 81, 531]);
  assert.deepEqual(figures(invoice.computeInvoiceFigures(order)), {
    subtotal: 500, discount: 50, tax: 81, cgst: 40.5, sgst: 40.5, total: 531
  });
});

// Invalid coupons cannot pass order-route validation, but invoice calculations
// can still encounter them on an existing or externally supplied order object.
[
  { code: 'SAVE10', price: 100, error: /minimum order/, total: 118 },
  { code: 'DIWALI20', price: 1000, error: /expired/, total: 1180 },
  { code: 'FLAT50', price: 10, error: /minimum order/, total: 11.8 }
].forEach(function (scenario) {
  test('invoice ignores rejected coupon ' + scenario.code +
    ' on subtotal ' + scenario.price, function () {
    var validation = coupons.validate(scenario.code, scenario.price);
    assert.equal(validation.valid, false);
    assert.match(validation.error, scenario.error);
    var order = billedOrder([item(1, scenario.price, '0902')], scenario.code);
    assert.equal(order.discount, 0);
    var result = invoice.computeInvoiceFigures(order);
    assert.equal(result.discount, 0);
    assert.equal(result.total, scenario.total);
  });
});

test('invoice and billing both normalize coupon codes', function () {
  assert.equal(coupons.normalizeCode(' save10 '), 'SAVE10');
  assert.equal(coupons.validate(' save10 ', 500).valid, true);
  var order = billedOrder([item(1, 500, '0902')], ' save10 ');
  assert.equal(order.total, 531);
  assert.equal(invoice.computeInvoiceFigures(order).discount, 50);
  assert.equal(invoice.computeInvoiceFigures(order).total, 531);
});

[
  { rate: 5, billedTax: 5, invoiceTax: 5, invoicePercent: 5 },
  { rate: 0.05, billedTax: 5, invoiceTax: 5, invoicePercent: 5 },
  { rate: 0, billedTax: 0, invoiceTax: 0, invoicePercent: 0 }
].forEach(function (scenario) {
  test('explicit gstRate ' + scenario.rate +
    ' has the same interpretation in billing and invoices', function () {
    var order = billedOrder([item(1, 100, '0902', { gstRate: scenario.rate })]);
    var result = invoice.computeInvoiceFigures(order);
    assert.equal(order.tax, scenario.billedTax);
    assert.equal(result.tax, scenario.invoiceTax);
    assert.equal(result.rows[0].gstPercent, scenario.invoicePercent);
  });
});

test('CURRENT BEHAVIOUR: HSN lookup matches exact keys rather than prefixes', function () {
  assert.equal(tax.getRateForItem({ hsn: '1006' }), 0.05);
  assert.equal(tax.getRateForItem({ hsn: '100630' }), 0.18);
  assert.equal(tax.getRateForItem({ hsn: 'UNKNOWN' }), 0.18);
  assert.equal(tax.getRateForItem({}), 0.18);
});

test('invoice and billing both round GST per line', function () {
  var items = [item(1, 0.03, '0902'), item(2, 0.03, '0902')];
  var billed = pricing.computeTotals(items, '');
  var printed = invoice.computeInvoiceFigures(billedOrder(items));
  assert.deepEqual(figures(billed), {
    subtotal: 0.06, discount: 0, tax: 0.02, cgst: 0.01, sgst: 0.01, total: 0.08
  });
  assert.deepEqual(figures(printed), {
    subtotal: 0.06, discount: 0, tax: 0.02, cgst: 0.01, sgst: 0.01, total: 0.08
  });
  assert.deepEqual(printed.rows.map(function (row) { return row.lineTax; }), [0.01, 0.01]);
});

test('CURRENT BEHAVIOUR: order records omit calculated GST splits and line breakdowns', function () {
  var order = billedOrder([item(1, 100, '1006')]);
  assert.equal(order.tax, 5);
  assert.equal(order.total, 105);
  ['cgst', 'sgst', 'taxable', 'lines'].forEach(function (key) {
    assert.equal(Object.hasOwn(order, key), false);
  });
  assert.equal(Object.hasOwn(order.items[0], 'gstRate'), false);
});

test('rendering uses billing GST and preserves the warning for inconsistent stored totals', function () {
  var order = billedOrder([item(1, 100, '1006')]);
  var before = JSON.stringify(order);
  var html = invoice.render(order);
  assert.match(html, /<td class="r">5%<\/td>/);
  assert.match(html, /CGST \+ SGST \(Total GST\)<\/td><td class="r">₹5\.00/);
  assert.match(html, /Invoice Total<\/td><td class="r">₹105\.00/);
  assert.doesNotMatch(html, /Accountant Reconciliation Notice:/);
  assert.equal(JSON.stringify(order), before, 'render leaves billed figures unchanged');
  order.subtotal = 900;
  order.discount = 800;
  order.tax = 700;
  order.total = 600;
  assert.deepEqual(figures(invoice.computeInvoiceFigures(order)), {
    subtotal: 100, discount: 0, tax: 5, cgst: 2.5, sgst: 2.5, total: 105
  });
  var inconsistentHtml = invoice.render(order);
  assert.match(inconsistentHtml, /Accountant Reconciliation Notice:/);
  assert.match(inconsistentHtml, /Order Ledger recorded total \(₹600\.00\) by -₹495\.00/);
});

test('SAVE10 order reconciles both tax and total after the invoice fix', function () {
  var order = billedOrder([item(1, 500, '0902')], 'SAVE10');
  var result = reports.getGstReconciliation({ orders: [order] });
  assert.equal(result.totalChecked, 1);
  assert.equal(result.mismatchCount, 0);
  assert.equal(result.totalDelta, 0);
  assert.equal(result.rows[0].matched, true);
  assert.equal(result.rows[0].invoiceTax, 81);
  assert.equal(result.rows[0].invoiceDiscount, 50);
});

test('CURRENT BEHAVIOUR: tax-only mismatch has no printed warning but fails reconciliation with zero totalDelta', function () {
  var order = billedOrder([item(1, 500, '0902')], 'SAVE10');
  // Deliberately inconsistent stored data keeps this unrelated report/UI behavior pinned.
  order.tax = 90;
  assert.doesNotMatch(invoice.render(order), /Accountant Reconciliation Notice:/);
  var result = reports.getGstReconciliation({ orders: [order] });
  assert.equal(result.totalChecked, 1);
  assert.equal(result.mismatchCount, 1);
  assert.equal(result.totalDelta, 0);
  assert.deepEqual(result.rows[0], {
    orderId: 1, date: '01/04/2026', customer: 'Test customer', coupon: 'SAVE10',
    ledgerSubtotal: 500, ledgerDiscount: 50, ledgerTax: 90, ledgerTotal: 531,
    invoiceDiscount: 50, invoiceTax: 81, invoiceTotal: 531, delta: 0, matched: false
  });
});

test('reconciliation sums absolute total variances and excludes cancelled orders', function () {
  var positive = billedOrder([item(1, 100, '1006')]);
  var negative = billedOrder([item(2, 2000, '0902')], 'SAVE10');
  // Inject stored-total inconsistencies rather than depending on the fixed invoice bug.
  positive.total = 92; // Computed 105: +13
  negative.total = 2242; // Computed 2183: -59
  var cancelled = billedOrder([item(3, 100, '1006')]);
  cancelled.status = 'cancelled';
  var result = reports.getGstReconciliation({ orders: [positive, negative, cancelled] });
  assert.equal(result.totalChecked, 2);
  assert.equal(result.mismatchCount, 2);
  assert.equal(result.totalDelta, 72);
  assert.deepEqual(result.rows.map(function (row) { return row.delta; }), [13, -59]);
});

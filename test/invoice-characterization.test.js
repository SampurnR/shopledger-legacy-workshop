var test = require('node:test');
var assert = require('node:assert/strict');
var pricing = require('../lib/pricing');
var invoice = require('../lib/invoice');

test('invoice figures match the order ledger and its per-line GST calculation', function () {
  var items = [
    { id: 1, name: 'Rice', sku: 'RICE', hsn: '1006', price: 200, qty: 2 },
    { id: 2, name: 'Ghee', sku: 'GHEE', hsn: '0405', price: 1000, qty: 1 }
  ];
  var priced = pricing.computeTotals(items, 'WELCOME');
  var invoiced = invoice.computeInvoiceFigures({ items: items, coupon: 'WELCOME', total: priced.total });

  assert.deepEqual({
    subtotal: invoiced.subtotal,
    discount: invoiced.discount,
    tax: invoiced.tax,
    cgst: invoiced.cgst,
    sgst: invoiced.sgst,
    total: invoiced.total
  }, {
    subtotal: priced.subtotal,
    discount: priced.discount,
    tax: priced.tax,
    cgst: priced.cgst,
    sgst: priced.sgst,
    total: priced.total
  });
  assert.deepEqual(invoiced.rows.map(function (row) {
    return { gstPercent: row.gstPercent, lineTax: row.lineTax };
  }), priced.lines.map(function (line) {
    return { gstPercent: line.gstPercent, lineTax: line.tax };
  }));
  assert.doesNotMatch(invoice.render({ items: items, coupon: 'WELCOME', total: priced.total }), /Accountant Reconciliation Notice/);
});

test('invoice preserves recorded totals when current pricing differs for a historical order', function () {
  var order = {
    items: [{ id: 1, name: 'Rice', hsn: '1006', price: 100, qty: 1 }],
    coupon: 'WELCOME',
    subtotal: 100,
    discount: 2,
    tax: 18,
    total: 116
  };
  var invoiced = invoice.computeInvoiceFigures(order);

  assert.deepEqual({
    subtotal: invoiced.subtotal,
    discount: invoiced.discount,
    tax: invoiced.tax,
    cgst: invoiced.cgst,
    sgst: invoiced.sgst,
    total: invoiced.total
  }, { subtotal: 100, discount: 2, tax: 18, cgst: 9, sgst: 9, total: 116 });
  assert.match(invoice.render(order), /Per-line GST figures use current tax and coupon rules/);
});

test('invoice uses HSN slabs and applies line GST after the coupon discount', function () {
  var items = [{ id: 1, name: 'Rice', hsn: '1006', price: 200, qty: 2 }];
  var priced = pricing.computeTotals(items, 'FLAT50');
  var billedOrder = {
    id: 1,
    items: items,
    coupon: 'FLAT50',
    subtotal: priced.subtotal,
    discount: priced.discount,
    tax: priced.tax,
    total: priced.total
  };
  var invoiced = invoice.computeInvoiceFigures(billedOrder);

  assert.deepEqual({
    subtotal: priced.subtotal,
    discount: priced.discount,
    tax: priced.tax,
    total: priced.total
  }, { subtotal: 400, discount: 50, tax: 17.5, total: 367.5 });
  assert.deepEqual({
    subtotal: invoiced.subtotal,
    discount: invoiced.discount,
    tax: invoiced.tax,
    total: invoiced.total,
    lineTax: invoiced.rows[0].lineTax
  }, { subtotal: 400, discount: 50, tax: 17.5, total: 367.5, lineTax: 17.5 });
  assert.doesNotMatch(invoice.render(billedOrder), /Accountant Reconciliation Notice/);
});

test('invoice percent coupons match the order discount cap and total', function () {
  var items = [{ id: 1, name: 'Ghee', hsn: '0405', price: 1000, qty: 3 }];
  var priced = pricing.computeTotals(items, 'SAVE10');
  var invoiced = invoice.computeInvoiceFigures({ items: items, coupon: 'SAVE10' });

  assert.deepEqual({ discount: priced.discount, tax: priced.tax, total: priced.total }, {
    discount: 150, tax: 342, total: 3192
  });
  assert.deepEqual({ discount: invoiced.discount, tax: invoiced.tax, total: invoiced.total }, {
    discount: 150, tax: 342, total: 3192
  });
});

test('invoice resolves decimal gstRate consistently and splits GST across CGST and SGST', function () {
  var item = { id: 1, name: 'Explicit rate item', price: 100, qty: 1, gstRate: 0.05 };
  var priced = pricing.computeTotals([item], '');
  var invoiced = invoice.computeInvoiceFigures({ items: [item] });

  assert.deepEqual({ tax: priced.tax, gstPercent: priced.lines[0].gstPercent }, { tax: 5, gstPercent: 5 });
  assert.deepEqual({ tax: invoiced.tax, gstPercent: invoiced.rows[0].gstPercent, cgst: invoiced.cgst, sgst: invoiced.sgst }, {
    tax: 5, gstPercent: 5, cgst: 2.5, sgst: 2.5
  });
});

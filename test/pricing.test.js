const test = require('node:test');
const assert = require('node:assert/strict');
const pricing = require('../lib/pricing');
const tax = require('../lib/tax');
const invoice = require('../lib/invoice');

test('HSN prefixes and explicit GST values resolve consistently', function () {
  assert.equal(tax.getRateForItem({ hsn: '100630' }), 0.05);
  assert.equal(tax.getRateForItem({ gstRate: '12', hsn: '1006' }), 0.12);
  assert.equal(tax.getRateForItem({ gstRate: 'invalid', hsn: '1006' }), 0.05);
  assert.equal(tax.getRateForItem({ gstRate: -1, hsn: '1006' }), 0.05);
});

test('order pricing and invoice share discount-before-tax figures', function () {
  const items = [{ id: 1, name: 'Rice', hsn: '100630', price: 100, qty: 2 }];
  const orderTotals = pricing.computeTotals(items, 'welcome');
  const invoiceTotals = invoice.computeInvoiceFigures({ items, coupon: 'WELCOME', discount: orderTotals.discount, total: orderTotals.total });
  assert.equal(orderTotals.subtotal, 200);
  assert.equal(orderTotals.discount, 10);
  assert.equal(orderTotals.tax, 9.5);
  assert.equal(orderTotals.total, 199.5);
  assert.equal(invoiceTotals.discount, 10);
  assert.equal(invoiceTotals.tax, 9.5);
  assert.equal(invoiceTotals.total, 199.5);
  assert.equal(invoiceTotals.rows[0].gstPercent, 5);
  assert.equal(invoiceTotals.rows[0].lineTax, 9.5);
});

test('invoice keeps the persisted discount after its coupon expires', function () {
  const result = invoice.computeInvoiceFigures({
    coupon: 'DIWALI20',
    discount: 20,
    items: [{ name: 'Rice', hsn: '1006', gstRate: 0.05, price: 100, qty: 1 }]
  });
  assert.equal(result.discount, 20);
  assert.equal(result.tax, 4);
  assert.equal(result.total, 84);
});

test('multiple small invoice lines round GST per line at cent boundaries', function () {
  const items = [1, 2, 3].map(id => ({ id, name: 'Small item', hsn: '1006', price: 0.10, qty: 1 }));
  const totals = pricing.computeTotals(items, '');
  const figures = invoice.computeInvoiceFigures({ items, discount: 0 });

  assert.equal(totals.subtotal, 0.30);
  assert.deepEqual(totals.lines.map(line => line.tax), [0.01, 0.01, 0.01]);
  assert.equal(totals.tax, 0.03);
  assert.equal(figures.tax, 0.03);
  assert.equal(figures.total, 0.33);
});

test('discount is allocated across multiple lines before GST', function () {
  const items = [
    { id: 1, name: 'A', hsn: '1006', price: 10, qty: 1 },
    { id: 2, name: 'B', hsn: '1006', price: 20, qty: 1 },
    { id: 3, name: 'C', hsn: '1006', price: 70, qty: 1 }
  ];
  const totals = pricing.computeTotals(items, 'WELCOME');

  assert.equal(totals.discount, 5);
  assert.deepEqual(totals.lines.map(line => line.discount), [0.5, 1, 3.5]);
  assert.deepEqual(totals.lines.map(line => line.taxable), [9.5, 19, 66.5]);
  assert.deepEqual(totals.lines.map(line => line.tax), [0.48, 0.95, 3.33]);
  assert.equal(totals.tax, 4.76);
  assert.equal(totals.total, 99.76);
});

test('hostile invoice text is escaped in rendered HTML', function () {
  const html = invoice.render({
    id: 1,
    customer: '<img src=x onerror="alert(1)">',
    items: [{ name: '\"><script>alert(1)</script>', sku: "' onclick='alert(1)", hsn: '1006', price: 1, qty: 1 }],
    discount: 0,
    total: 1.05
  });

  assert.match(html, /&lt;img src=x onerror=&quot;alert\(1\)&quot;&gt;/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.doesNotMatch(html, /<img src=x|<script>alert/);
});

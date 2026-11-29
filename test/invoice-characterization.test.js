const test = require('node:test');
const assert = require('node:assert/strict');

const pricing = require('../lib/pricing');
const invoice = require('../lib/invoice');

test('invoice matches the HSN GST slab and total used when the customer is billed', function () {
  const items = [{ id: 1, name: 'Rice', hsn: '1006', price: 640, qty: 1 }];
  const billed = pricing.computeTotals(items, '');
  const invoiced = invoice.computeInvoiceFigures({ items: items, coupon: '' });

  assert.equal(invoiced.rows[0].gstPercent, billed.lines[0].gstPercent);
  assert.equal(invoiced.rows[0].lineTax, billed.lines[0].tax);
  assert.equal(invoiced.subtotal, billed.subtotal);
  assert.equal(invoiced.tax, billed.tax);
  assert.equal(invoiced.total, billed.total);
});

test('invoice uses the billed coupon discount, discounted GST, and total', function () {
  const items = [{ id: 2, name: 'Rice', hsn: '1006', price: 1000, qty: 1 }];
  const billed = pricing.computeTotals(items, 'WELCOME');
  const invoiced = invoice.computeInvoiceFigures({ items: items, coupon: 'WELCOME' });

  assert.equal(invoiced.discount, billed.discount);
  assert.equal(invoiced.tax, billed.tax);
  assert.equal(invoiced.total, billed.total);
});

test('invoice rounds line GST the same way as billing', function () {
  const items = [
    { id: 3, name: 'Small item A', price: 0.05, qty: 1, gstRate: 10 },
    { id: 4, name: 'Small item B', price: 0.05, qty: 1, gstRate: 10 }
  ];
  const billed = pricing.computeTotals(items, '');
  const invoiced = invoice.computeInvoiceFigures({ items: items, coupon: '' });

  assert.equal(invoiced.tax, billed.tax);
  assert.deepEqual(invoiced.rows.map(function (row) { return row.lineTax; }),
    billed.lines.map(function (line) { return line.tax; }));
});

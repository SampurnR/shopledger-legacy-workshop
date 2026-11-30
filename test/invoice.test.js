const test = require('node:test');
const assert = require('node:assert/strict');

const pricing = require('../lib/pricing');
const invoice = require('../lib/invoice');

function riceOrder(coupon = '') {
  return {
    id: 1,
    date: '2026-11-29',
    customer: 'In-memory customer',
    paymentMode: 'cash',
    coupon,
    items: [{ id: 1, sku: 'RICE-1', name: 'Rice', hsn: '1006', price: 100, qty: 1 }]
  };
}

test('CURRENT BEHAVIOUR — pricing applies HSN GST to discounted taxable value', () => {
  const totals = pricing.computeTotals(riceOrder('WELCOME').items, 'WELCOME');

  assert.deepEqual(totals, {
    subtotal: 100,
    discount: 5,
    taxable: 95,
    tax: 4.75,
    cgst: 2.38,
    sgst: 2.37,
    total: 99.75,
    lines: [{
      id: 1,
      name: 'Rice',
      hsn: '1006',
      gstPercent: 5,
      gross: 100,
      discount: 5,
      taxable: 95,
      tax: 4.75,
      net: 99.75
    }]
  });
});

test('invoice applies the HSN slab to the invoice GST and line tax', () => {
  const order = riceOrder();
  const figures = invoice.computeInvoiceFigures(order);

  assert.equal(figures.subtotal, 100);
  assert.equal(figures.tax, 5);
  assert.equal(figures.cgst, 2.5);
  assert.equal(figures.sgst, 2.5);
  assert.equal(figures.total, 105);
  assert.deepEqual(figures.rows[0], {
    name: 'Rice',
    sku: 'RICE-1',
    hsn: '1006',
    qty: 1,
    price: 100,
    gstPercent: 5,
    line: 100,
    lineTax: 5
  });
});

test('invoice applies the billed coupon discount before GST and reports matching totals', () => {
  const order = riceOrder('WELCOME');
  const billed = pricing.computeTotals(order.items, order.coupon);
  order.subtotal = billed.subtotal;
  order.discount = billed.discount;
  order.tax = billed.tax;
  order.total = billed.total;

  const figures = invoice.computeInvoiceFigures(order);

  assert.equal(billed.total, 99.75);
  assert.equal(figures.subtotal, 100);
  assert.equal(figures.tax, 4.75);
  assert.equal(figures.cgst, 2.38);
  assert.equal(figures.sgst, 2.37);
  assert.equal(figures.discount, 5);
  assert.equal(figures.total, 99.75);
  assert.equal(figures.rows[0].gstPercent, 5);
  assert.equal(figures.rows[0].lineTax, 4.75);

  const html = invoice.render(order);
  assert.doesNotMatch(html, /Invoice computed total/);
  assert.match(html, /CGST \+ SGST \(Total GST\)/);
  assert.doesNotMatch(html, />CGST<|>SGST</);
});

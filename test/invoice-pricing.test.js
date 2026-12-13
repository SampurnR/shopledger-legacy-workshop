'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const pricing = require('../lib/pricing');
const invoice = require('../lib/invoice');

test('CURRENT BEHAVIOUR: order pricing uses the item HSN slab and taxes the discounted value', () => {
  const items = [
    { id: 1, name: 'Rice', sku: 'RICE-1', hsn: '1006', price: 100, qty: 1 },
    { id: 2, name: 'Ghee', sku: 'GHEE-1', hsn: '0405', price: 100, qty: 1 }
  ];

  const totals = pricing.computeTotals(items, '');

  assert.deepEqual({
    subtotal: totals.subtotal,
    discount: totals.discount,
    taxable: totals.taxable,
    tax: totals.tax,
    cgst: totals.cgst,
    sgst: totals.sgst,
    total: totals.total,
    lineTaxes: totals.lines.map(line => line.tax),
    lineRates: totals.lines.map(line => line.gstPercent)
  }, {
    subtotal: 200,
    discount: 0,
    taxable: 200,
    tax: 17,
    cgst: 8.5,
    sgst: 8.5,
    total: 217,
    lineTaxes: [5, 12],
    lineRates: [5, 12]
  });
});

test('invoice HSN GST and totals match order pricing for lines stored without gstRate', () => {
  const order = {
    items: [
      { id: 1, name: 'Rice', sku: 'RICE-1', hsn: '1006', price: 640, qty: 1 },
      { id: 2, name: 'Ghee', sku: 'GHEE-1', hsn: '0405', price: 450, qty: 1 }
    ]
  };

  const orderTotals = pricing.computeTotals(order.items, '');
  const figures = invoice.computeInvoiceFigures(order);

  assert.deepEqual({
    subtotal: figures.subtotal,
    discount: figures.discount,
    tax: figures.tax,
    cgst: figures.cgst,
    sgst: figures.sgst,
    total: figures.total,
    lineBreakdowns: figures.rows.map(line => ({
      gstPercent: line.gstPercent,
      discount: line.discount,
      taxable: line.taxable,
      tax: line.lineTax
    }))
  }, {
    subtotal: orderTotals.subtotal,
    discount: orderTotals.discount,
    tax: orderTotals.tax,
    cgst: orderTotals.cgst,
    sgst: orderTotals.sgst,
    total: orderTotals.total,
    lineBreakdowns: orderTotals.lines.map(line => ({
      gstPercent: line.gstPercent,
      discount: line.discount,
      taxable: line.taxable,
      tax: line.tax
    }))
  });
});

test('coupon invoice totals and line GST match the billed calculation, including discount caps', () => {
  const cases = [
    {
      coupon: 'SAVE10',
      items: [{ id: 1, name: 'Rice', hsn: '1006', price: 1000, qty: 1 }]
    },
    {
      coupon: 'WHOLESALE15',
      items: [{ id: 1, name: 'Rice', hsn: '1006', price: 4000, qty: 1 }]
    }
  ];

  for (const example of cases) {
    const expected = pricing.computeTotals(example.items, example.coupon);
    const figures = invoice.computeInvoiceFigures({
      coupon: example.coupon,
      items: example.items
    });

    assert.deepEqual({
      subtotal: figures.subtotal,
      discount: figures.discount,
      tax: figures.tax,
      total: figures.total,
      lineTax: figures.rows[0].lineTax,
      lineDiscount: figures.rows[0].discount,
      lineTaxable: figures.rows[0].taxable
    }, {
      subtotal: expected.subtotal,
      discount: expected.discount,
      tax: expected.tax,
      total: expected.total,
      lineTax: expected.lines[0].tax,
      lineDiscount: expected.lines[0].discount,
      lineTaxable: expected.lines[0].taxable
    });
  }
});

test('invoice HTML shows the billed total and does not show a reconciliation warning', () => {
  const items = [{ id: 1, name: 'Rice', sku: 'RICE-1', hsn: '1006', price: 100, qty: 1 }];
  const totals = pricing.computeTotals(items, '');
  const order = {
    id: 1001,
    date: '01/01/2026',
    status: 'completed',
    customer: 'Walk-in',
    paymentMode: 'cash',
    coupon: '',
    subtotal: totals.subtotal,
    discount: totals.discount,
    tax: totals.tax,
    total: totals.total,
    items
  };

  const html = invoice.render(order);

  assert.match(html, /GST Amt<\/th>/);
  assert.match(html, /5%<\/td><td class="r">₹5\.00<\/td>/);
  assert.match(html, /Invoice Total<\/td><td class="r">₹105\.00<\/td>/);
  assert.doesNotMatch(html, /Accountant Reconciliation Notice/);
});

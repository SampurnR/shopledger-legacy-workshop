'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const invoice = require('../lib/invoice');
const pricing = require('../lib/pricing');

const cases = [
  {
    name: 'INVOICE MATCHES CHECKOUT: #1001 mixed 5% and 12% HSN items without a coupon',
    order: {
      id: 1001,
      coupon: '',
      items: [
        { name: '5% HSN item', price: 250, qty: 1, hsn: '1006', gstRate: null },
        { name: '12% HSN item', price: 250, qty: 1, hsn: '0405', gstRate: null }
      ]
    },
    invoiceExpected: { subtotal: 500, discount: 0, tax: 42.5, total: 542.5 },
    checkoutExpected: { subtotal: 500, discount: 0, tax: 42.5, total: 542.5 }
  },
  {
    name: 'INVOICE MATCHES CHECKOUT: #1002 SAVE10 on ₹1,020 subtotal',
    order: {
      id: 1002,
      coupon: 'SAVE10',
      items: [
        { name: 'Rice', price: 640, qty: 1, hsn: '1006', gstRate: null },
        { name: 'Sunflower oil', price: 190, qty: 2, hsn: '1512', gstRate: null }
      ]
    },
    invoiceExpected: { subtotal: 1020, discount: 102, tax: 45.9, total: 963.9 },
    checkoutExpected: { subtotal: 1020, discount: 102, tax: 45.9, total: 963.9 }
  },
  {
    name: 'INVOICE MATCHES CHECKOUT: #1004 SAVE10 exceeds the ₹150 discount cap',
    order: {
      id: 1004,
      coupon: 'SAVE10',
      items: [
        { name: 'Groundnut oil', price: 1120, qty: 2, hsn: '1508', gstRate: null }
      ]
    },
    invoiceExpected: { subtotal: 2240, discount: 150, tax: 104.5, total: 2194.5 },
    checkoutExpected: { subtotal: 2240, discount: 150, tax: 104.5, total: 2194.5 }
  },
  {
    name: 'INVOICE MATCHES CHECKOUT: #1008 all 18% items without a coupon',
    order: {
      id: 1008,
      coupon: '',
      items: [
        { name: 'Packaged tea', price: 140, qty: 1, hsn: '0902', gstRate: null },
        { name: 'Kokum concentrate', price: 180, qty: 2, hsn: '2106', gstRate: null }
      ]
    },
    invoiceExpected: { subtotal: 500, discount: 0, tax: 90, total: 590 },
    checkoutExpected: { subtotal: 500, discount: 0, tax: 90, total: 590 }
  }
];

for (const scenario of cases) {
  test(scenario.name, () => {
    const actualInvoice = invoice.computeInvoiceFigures(scenario.order);
    const actualCheckout = pricing.computeTotals(scenario.order.items, scenario.order.coupon);

    assert.deepEqual(
      {
        subtotal: actualInvoice.subtotal,
        discount: actualInvoice.discount,
        tax: actualInvoice.tax,
        total: actualInvoice.total
      },
      scenario.invoiceExpected
    );
    assert.deepEqual(
      {
        subtotal: actualCheckout.subtotal,
        discount: actualCheckout.discount,
        tax: actualCheckout.tax,
        total: actualCheckout.total
      },
      scenario.checkoutExpected
    );
    assert.deepEqual(
      {
        cgst: actualInvoice.cgst,
        sgst: actualInvoice.sgst,
        rows: actualInvoice.rows.map(row => ({
          gstPercent: row.gstPercent,
          line: row.line,
          lineTax: row.lineTax
        }))
      },
      {
        cgst: actualCheckout.cgst,
        sgst: actualCheckout.sgst,
        rows: actualCheckout.lines.map(line => ({
          gstPercent: line.gstPercent,
          line: line.gross,
          lineTax: line.tax
        }))
      }
    );
  });
}


'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const invoice = require('../lib/invoice');

test('invoice uses HSN slabs and checkout totals for order 1002', () => {
  // In-memory copy of the order line items; never load the live JSON store.
  const order = {
    id: 1002,
    coupon: 'SAVE10',
    items: [
      { id: 1, sku: 'GRN-001', name: 'Indrayani Basmati Rice 5kg', hsn: '1006', price: 640, qty: 1 },
      { id: 4, sku: 'OIL-001', name: 'Cold-Pressed Sunflower Oil 1L', hsn: '1512', price: 190, qty: 2 }
    ]
  };

  const result = invoice.computeInvoiceFigures(order);

  assert.deepEqual({
    subtotal: result.subtotal,
    discount: result.discount,
    tax: result.tax,
    cgst: result.cgst,
    sgst: result.sgst,
    total: result.total,
    rowRates: result.rows.map((row) => row.gstPercent),
    rowTaxes: result.rows.map((row) => row.lineTax)
  }, {
    subtotal: 1020,
    discount: 102,
    tax: 45.9,
    cgst: 22.95,
    sgst: 22.95,
    total: 963.9,
    rowRates: [5, 5],
    rowTaxes: [28.8, 17.1]
  });
});

test('invoice applies the SAVE10 discount cap for order 1004', () => {
  const order = {
    id: 1004,
    coupon: 'SAVE10',
    items: [
      { id: 9, sku: 'SYR-001', name: 'Syrup', hsn: '2106', price: 2000, qty: 1 }
    ]
  };

  const result = invoice.computeInvoiceFigures(order);

  assert.deepEqual({
    discount: result.discount,
    tax: result.tax,
    total: result.total
  }, {
    discount: 150,
    tax: 333,
    total: 2183
  });
});

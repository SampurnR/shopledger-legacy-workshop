// CP4 — Correct-behaviour tests for the invoice engine (Ticket 1).
//
// Written BEFORE the fix and shown failing first: the invoice must agree
// with the checkout/ledger figures (lib/pricing.js) for every order.
// All data is in-memory replicas of the seeded orders — tests never touch
// data/db.json.
//
// Run: node --test
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const invoice = require('../lib/invoice');

// In-memory replicas of all 8 seeded orders, with the figures the ledger
// (checkout) recorded for them. The invoice must reproduce these exactly.
const SEEDED = [
  {
    id: 1001, coupon: '',
    items: [
      { id: 8, sku: 'TEA-001', name: 'Assam Tea 500g', hsn: '0902', price: 140, qty: 2 },
      { id: 3, sku: 'DAL-001', name: 'Toor Dal 1kg', hsn: '0713', price: 165, qty: 2 }
    ],
    subtotal: 610, discount: 0, tax: 66.9, total: 676.9
  },
  {
    id: 1002, coupon: 'SAVE10',
    items: [
      { id: 1, sku: 'GRN-001', name: 'Indrayani Basmati Rice 5kg', hsn: '1006', price: 640, qty: 1 },
      { id: 4, sku: 'OIL-001', name: 'Cold-Pressed Sunflower Oil 1L', hsn: '1512', price: 190, qty: 2 }
    ],
    subtotal: 1020, discount: 102, tax: 45.9, total: 963.9
  },
  {
    id: 1003, coupon: 'FLAT50',
    items: [
      { id: 2, sku: 'GHE-001', name: 'A2 Gir Cow Ghee 500ml', hsn: '0405', price: 260, qty: 1 },
      { id: 8, sku: 'TEA-001', name: 'Assam Tea 500g', hsn: '0902', price: 140, qty: 1 }
    ],
    subtotal: 400, discount: 50, tax: 49.35, total: 399.35
  },
  {
    id: 1004, coupon: 'SAVE10',
    items: [
      { id: 5, sku: 'OIL-002', name: 'Cold-Pressed Groundnut Oil 5L', hsn: '1508', price: 1120, qty: 2 }
    ],
    subtotal: 2240, discount: 150, tax: 104.5, total: 2194.5
  },
  {
    id: 1005, coupon: 'FLAT50',
    items: [
      { id: 1, sku: 'GRN-001', name: 'Indrayani Basmati Rice 5kg', hsn: '1006', price: 640, qty: 1 },
      { id: 10, sku: 'SYP-001', name: 'Rose Syrup 750ml', hsn: '2106', price: 180, qty: 2 }
    ],
    subtotal: 1000, discount: 50, tax: 91.96, total: 1041.96
  },
  {
    id: 1006, coupon: 'WELCOME',
    items: [
      { id: 2, sku: 'GHE-001', name: 'A2 Gir Cow Ghee 500ml', hsn: '0405', price: 450, qty: 2 },
      { id: 9, sku: 'COF-001', name: 'Coffee Blend 250g', hsn: '0901', price: 310, qty: 1 }
    ],
    subtotal: 1210, discount: 60.5, tax: 155.61, total: 1305.11
  },
  {
    id: 1007, coupon: '',
    items: [
      { id: 2, sku: 'GHE-001', name: 'A2 Gir Cow Ghee 500ml', hsn: '0405', price: 450, qty: 2 },
      { id: 4, sku: 'OIL-001', name: 'Cold-Pressed Sunflower Oil 1L', hsn: '1512', price: 190, qty: 2 }
    ],
    subtotal: 1280, discount: 0, tax: 127, total: 1407
  },
  {
    id: 1008, coupon: '',
    items: [
      { id: 8, sku: 'TEA-001', name: 'Assam Tea 500g', hsn: '0902', price: 140, qty: 1 },
      { id: 10, sku: 'SYP-001', name: 'Rose Syrup 750ml', hsn: '2106', price: 180, qty: 2 }
    ],
    subtotal: 500, discount: 0, tax: 90, total: 590
  }
];

test('invoice agrees with the ledger for every seeded order', function () {
  for (const order of SEEDED) {
    const fig = invoice.computeInvoiceFigures(order);
    assert.equal(fig.subtotal, order.subtotal, 'order #' + order.id + ' subtotal');
    assert.equal(fig.discount, order.discount, 'order #' + order.id + ' discount');
    assert.equal(fig.tax, order.tax, 'order #' + order.id + ' tax');
    assert.equal(fig.total, order.total, 'order #' + order.id + ' total');
    assert.equal(fig.cgst + fig.sgst, fig.tax, 'order #' + order.id + ' CGST+SGST');
  }
});

test('Ticket 1, order #1002: invoice total is 963.90, not 1083.24', function () {
  const fig = invoice.computeInvoiceFigures(SEEDED[1]);
  assert.equal(fig.tax, 45.9);
  assert.equal(fig.discount, 102);
  assert.equal(fig.total, 963.9);
});

test('Ticket 1, order #1004: SAVE10 discount is capped at 150', function () {
  const fig = invoice.computeInvoiceFigures(SEEDED[3]);
  assert.equal(fig.discount, 150);
  assert.equal(fig.tax, 104.5);
  assert.equal(fig.total, 2194.5);
});

test('HSN slabs are honoured: a 5% line is taxed at 5%, a 12% line at 12%', function () {
  const order = {
    id: 9002, coupon: '',
    items: [
      { id: 1, sku: 'GRN-001', name: 'Indrayani Basmati Rice 5kg', hsn: '1006', price: 640, qty: 1 },
      { id: 2, sku: 'GHE-001', name: 'A2 Gir Cow Ghee 500ml', hsn: '0405', price: 450, qty: 1 }
    ]
  };
  const fig = invoice.computeInvoiceFigures(order);
  assert.equal(fig.rows[0].gstPercent, 5);
  assert.equal(fig.rows[0].lineTax, 32);
  assert.equal(fig.rows[1].gstPercent, 12);
  assert.equal(fig.rows[1].lineTax, 54);
  assert.equal(fig.tax, 86);
  assert.equal(fig.total, 1176);
});

test('line tax is computed on the post-discount taxable value (#1002)', function () {
  const fig = invoice.computeInvoiceFigures(SEEDED[1]);
  // Rice: gross 640, SAVE10 share 64, taxable 576, 5% tax = 28.80.
  // Oil:  gross 380, SAVE10 share 38, taxable 342, 5% tax = 17.10.
  assert.equal(fig.rows[0].line, 640);
  assert.equal(fig.rows[0].lineTax, 28.8);
  assert.equal(fig.rows[1].line, 380);
  assert.equal(fig.rows[1].lineTax, 17.1);
});

test('percent discount is computed on the subtotal only, never on subtotal + tax', function () {
  const fig = invoice.computeInvoiceFigures(SEEDED[5]); // #1006, WELCOME 5%
  assert.equal(fig.discount, 60.5); // 5% of 1210, not 5% of (1210 + tax)
});

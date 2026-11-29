// CP3 — Characterization tests for the invoice engine (lib/invoice.js).
//
// These tests pin what computeInvoiceFigures() does. They were first written
// against the PRE-FIX behaviour (29 Nov 2026) with the wrong behaviour named
// "CURRENT BEHAVIOUR" — e.g. a 5% HSN line taxed at 18%, SAVE10's ₹150 cap
// ignored, percent discount computed on (subtotal + tax). CP4 fixed Ticket 1
// by delegating to pricing.computeTotals(), and the tests below were UPDATED
// to the correct behaviour (pre-fix values kept in the comments).
// All data is in-memory replicas of the seeded orders — tests never touch
// data/db.json.
//
// Run: node --test
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const invoice = require('../lib/invoice');
const pricing = require('../lib/pricing');

// In-memory replicas of seeded orders (items carry hsn, never gstRate —
// exactly like the real order lines stored by POST /api/orders).
function order1001() {
  return {
    id: 1001, coupon: '',
    items: [
      { id: 8, sku: 'TEA-001', name: 'Assam Tea 500g', hsn: '0902', price: 140, qty: 2 },
      { id: 3, sku: 'DAL-001', name: 'Toor Dal 1kg', hsn: '0713', price: 165, qty: 2 }
    ],
    subtotal: 610, discount: 0, tax: 66.9, total: 676.9
  };
}

function order1002() {
  return {
    id: 1002, coupon: 'SAVE10',
    items: [
      { id: 1, sku: 'GRN-001', name: 'Indrayani Basmati Rice 5kg', hsn: '1006', price: 640, qty: 1 },
      { id: 4, sku: 'OIL-001', name: 'Cold-Pressed Sunflower Oil 1L', hsn: '1512', price: 190, qty: 2 }
    ],
    subtotal: 1020, discount: 102, tax: 45.9, total: 963.9
  };
}

function order1003() {
  return {
    id: 1003, coupon: 'FLAT50',
    items: [
      { id: 2, sku: 'GHE-001', name: 'A2 Gir Cow Ghee 500ml', hsn: '0405', price: 260, qty: 1 },
      { id: 8, sku: 'TEA-001', name: 'Assam Tea 500g', hsn: '0902', price: 140, qty: 1 }
    ],
    subtotal: 400, discount: 50, tax: 49.35, total: 399.35
  };
}

function order1004() {
  return {
    id: 1004, coupon: 'SAVE10',
    items: [
      { id: 5, sku: 'OIL-002', name: 'Cold-Pressed Groundnut Oil 5L', hsn: '1508', price: 1120, qty: 2 }
    ],
    subtotal: 2240, discount: 150, tax: 104.5, total: 2194.5
  };
}

function order1006() {
  return {
    id: 1006, coupon: 'WELCOME',
    items: [
      { id: 2, sku: 'GHE-001', name: 'A2 Gir Cow Ghee 500ml', hsn: '0405', price: 450, qty: 2 },
      { id: 9, sku: 'COF-001', name: 'Coffee Blend 250g', hsn: '0901', price: 310, qty: 1 }
    ],
    subtotal: 1210, discount: 60.5, tax: 155.61, total: 1305.11
  };
}

function order1008() {
  return {
    id: 1008, coupon: '',
    items: [
      { id: 8, sku: 'TEA-001', name: 'Assam Tea 500g', hsn: '0902', price: 140, qty: 1 },
      { id: 10, sku: 'SYP-001', name: 'Rose Syrup 750ml', hsn: '2106', price: 180, qty: 2 }
    ],
    subtotal: 500, discount: 0, tax: 90, total: 590
  };
}

// UPDATED in CP4 (was "CURRENT BEHAVIOUR: taxed at 18%": tax 115.2, total 755.2).
test('a 5% HSN line is taxed at 5% on the invoice', function () {
  const order = {
    id: 9001, coupon: '',
    items: [{ id: 1, sku: 'GRN-001', name: 'Indrayani Basmati Rice 5kg', hsn: '1006', price: 640, qty: 1 }]
  };
  const fig = invoice.computeInvoiceFigures(order);
  assert.equal(fig.subtotal, 640);
  assert.equal(fig.tax, 32);
  assert.equal(fig.total, 672);
  assert.equal(fig.rows[0].gstPercent, 5);
});

// UPDATED in CP4 (was "CURRENT BEHAVIOUR": tax 183.6, discount 120.36, total 1083.24).
test('order #1002 invoice total matches the ledger (963.90)', function () {
  const fig = invoice.computeInvoiceFigures(order1002());
  assert.equal(fig.subtotal, 1020);
  assert.equal(fig.tax, 45.9);
  assert.equal(fig.discount, 102);
  assert.equal(fig.total, 963.9);
});

// UPDATED in CP4 (was "CURRENT BEHAVIOUR": discount 264.32, tax 403.2, total 2378.88).
test('SAVE10 max-discount cap (150) is respected on order #1004', function () {
  const fig = invoice.computeInvoiceFigures(order1004());
  assert.equal(fig.discount, 150);
  assert.equal(fig.tax, 104.5);
  assert.equal(fig.total, 2194.5);
});

// UPDATED in CP4 (was "CURRENT BEHAVIOUR": discount 71.39, tax 217.8, total 1356.41).
test('percent discount is computed on the subtotal only (#1006, WELCOME)', function () {
  const fig = invoice.computeInvoiceFigures(order1006());
  assert.equal(fig.discount, 60.5);
  assert.equal(fig.tax, 155.61);
  assert.equal(fig.total, 1305.11);
});

// UPDATED in CP4 (was "CURRENT BEHAVIOUR": tax 109.8, total 719.8).
test('no-coupon order with 5%/12% items honours the HSN slabs (#1001)', function () {
  const fig = invoice.computeInvoiceFigures(order1001());
  assert.equal(fig.tax, 66.9); // 18% tea + 5% dal
  assert.equal(fig.total, 676.9);
});

test('invoice matches the ledger when every item is 18% and there is no coupon (#1008)', function () {
  const fig = invoice.computeInvoiceFigures(order1008());
  assert.equal(fig.subtotal, 500);
  assert.equal(fig.discount, 0);
  assert.equal(fig.tax, 90);
  assert.equal(fig.total, 590);
});

// UPDATED in CP4 (was: tax 72, total 422 — the 12% ghee line was taxed at 18%).
test('flat coupon discount equals the flat value (#1003, FLAT50)', function () {
  const fig = invoice.computeInvoiceFigures(order1003());
  assert.equal(fig.discount, 50);
  assert.equal(fig.tax, 49.35);
  assert.equal(fig.total, 399.35);
});

// UPDATED in CP4 (was: cgst 91.8, sgst 91.8 on the wrong tax 183.6).
test('CGST + SGST split the invoice tax in half', function () {
  const fig = invoice.computeInvoiceFigures(order1002());
  assert.equal(fig.cgst, 22.95);
  assert.equal(fig.sgst, 22.95);
  assert.equal(fig.cgst + fig.sgst, fig.tax);
});

test('unknown coupon gives zero discount', function () {
  const order = order1008();
  order.coupon = 'NOPE';
  const fig = invoice.computeInvoiceFigures(order);
  assert.equal(fig.discount, 0);
  assert.equal(fig.total, 590);
});

// UPDATED in CP4 (was: rows[0].gstPercent 18, lineTax on the full gross).
test('invoice rows list one row per line with sku, hsn and gst percent', function () {
  const fig = invoice.computeInvoiceFigures(order1002());
  assert.equal(fig.rows.length, 2);
  assert.equal(fig.rows[0].sku, 'GRN-001');
  assert.equal(fig.rows[0].hsn, '1006');
  assert.equal(fig.rows[0].line, 640);
  assert.equal(fig.rows[0].gstPercent, 5);
  assert.equal(fig.rows[0].lineTax, 28.8); // 5% of post-discount 576
  assert.equal(fig.rows[1].line, 380);
  assert.equal(fig.rows[1].lineTax, 17.1); // 5% of post-discount 342
});

// Reference: the checkout path reproduces the stored ledger figures exactly.
// The invoice now agrees with it — the gap above was Ticket 1.
test('reference: checkout (pricing.computeTotals) reproduces the ledger figures', function () {
  const cases = [
    [order1001(), 676.9, 66.9, 0],
    [order1002(), 963.9, 45.9, 102],
    [order1003(), 399.35, 49.35, 50],
    [order1004(), 2194.5, 104.5, 150],
    [order1006(), 1305.11, 155.61, 60.5],
    [order1008(), 590, 90, 0]
  ];
  for (const [order, total, tax, discount] of cases) {
    const chk = pricing.computeTotals(order.items, order.coupon);
    assert.equal(chk.total, total, 'order #' + order.id + ' total');
    assert.equal(chk.tax, tax, 'order #' + order.id + ' tax');
    assert.equal(chk.discount, discount, 'order #' + order.id + ' discount');
  }
});

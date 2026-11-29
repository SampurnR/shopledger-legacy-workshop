'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var store = require('../lib/store');
var invoice = require('../lib/invoice');
var pricing = require('../lib/pricing');
var tax = require('../lib/tax');
var config = require('../config');
var ordersRouter = require('../routes/orders');

function placeOrderInMemory(body, db) {
  var originalRead = store.read;
  var originalWrite = store.write;
  var layer = ordersRouter.stack.filter(function (entry) {
    return entry.route && entry.route.path === '/orders' && entry.route.methods.post;
  })[0];
  var handler = layer.route.stack[0].handle;
  var result = { statusCode: 200, body: null };

  store.read = function () { return db; };
  store.write = function () {};

  try {
    handler(
      { body: body },
      {
        status: function (code) { result.statusCode = code; return this; },
        json: function (value) { result.body = value; return this; }
      }
    );
  } finally {
    store.read = originalRead;
    store.write = originalWrite;
  }

  return result;
}

function memoryDb(product) {
  return {
    nextOrderId: 1,
    nextSettlementId: 1,
    products: [product],
    orders: [],
    customers: [],
    settlements: [],
    auditLog: []
  };
}

test('invoice figures match order pricing for an HSN item with a coupon', function () {
  var db = memoryDb({
    id: 1, sku: 'RICE-1', name: 'Rice', hsn: '1006', price: 640, stock: 10, reserved: 0
  });
  var response = placeOrderInMemory({
    items: [{ id: 1, qty: 1 }],
    coupon: 'SAVE10',
    paymentMode: 'cash'
  }, db);

  assert.equal(response.statusCode, 201);
  assert.equal(response.body.subtotal, 640);
  assert.equal(response.body.discount, 64);
  assert.equal(response.body.tax, 28.8);
  assert.equal(response.body.total, 604.8);

  var figures = invoice.computeInvoiceFigures(response.body);
  assert.deepEqual({
    subtotal: figures.subtotal,
    discount: figures.discount,
    tax: figures.tax,
    cgst: figures.cgst,
    sgst: figures.sgst,
    total: figures.total,
    rowGstPercent: figures.rows[0].gstPercent
  }, {
    subtotal: 640,
    discount: 64,
    tax: 28.8,
    cgst: 14.4,
    sgst: 14.4,
    total: 604.8,
    rowGstPercent: 5
  });
});

test('invoice figures use the order coupon cap and matching GST', function () {
  var db = memoryDb({
    id: 2, sku: 'BULK-1', name: 'Bulk goods', hsn: '1006', price: 3000, stock: 20, reserved: 0
  });
  var response = placeOrderInMemory({
    items: [{ id: 2, qty: 1 }],
    coupon: 'WHOLESALE15'
  }, db);

  assert.equal(response.statusCode, 201);
  assert.equal(response.body.discount, 400);
  assert.equal(response.body.tax, 130);
  assert.equal(response.body.total, 2730);

  var figures = invoice.computeInvoiceFigures(response.body);
  assert.equal(figures.discount, 400);
  assert.equal(figures.tax, 130);
  assert.equal(figures.total, 2730);
  assert.equal(figures.rows[0].gstPercent, 5);
});

test('CURRENT BEHAVIOUR: GST helper uses explicit gstRate first, then exact HSN key, then default', function () {
  assert.equal(tax.getRateForItem({ hsn: '1006' }), 0.05);
  assert.equal(tax.getRateForItem({ hsn: '1006', gstRate: 12 }), 0.12);
  assert.equal(tax.getRateForItem({ hsn: '1006', gstRate: 0 }), 0);
  assert.equal(tax.getRateForItem({ hsn: '1006XX' }), 0.18);
  assert.deepEqual(tax.splitCgstSgst(1.01), { cgst: 0.51, sgst: 0.5 });
});

test('historical invoice preserves saved aggregates and does not invent missing line GST', function () {
  var savedOrder = {
    subtotal: 100,
    discount: 0,
    tax: 5,
    total: 105,
    coupon: '',
    items: [{ name: 'Rice', hsn: '1006', price: 100, qty: 1 }]
  };
  var figures = invoice.computeInvoiceFigures(savedOrder);

  assert.deepEqual({ tax: figures.tax, cgst: figures.cgst, sgst: figures.sgst, total: figures.total }, {
    tax: 5, cgst: 2.5, sgst: 2.5, total: 105
  });
  assert.equal(figures.rows[0].gstPercent, null);
  assert.equal(figures.rows[0].lineTax, null);
  assert.equal(savedOrder.total, 105);
});

test('invoice figures match the totals and GST breakdown recorded by order pricing', function () {
  var db = memoryDb({
    id: 3, sku: 'RICE-3', name: 'Rice', hsn: '1006', price: 640, stock: 10, reserved: 0
  });
  var response = placeOrderInMemory({
    items: [{ id: 3, qty: 1 }],
    coupon: 'SAVE10'
  }, db);
  var figures = invoice.computeInvoiceFigures(response.body);

  assert.equal(figures.subtotal, response.body.subtotal);
  assert.equal(figures.discount, response.body.discount);
  assert.equal(figures.tax, response.body.tax);
  assert.equal(figures.cgst, 14.4);
  assert.equal(figures.sgst, 14.4);
  assert.equal(figures.total, response.body.total);
  assert.equal(figures.rows[0].gstPercent, 5);
  assert.equal(figures.rows[0].lineTax, 28.8);
});

test('order placement persists a versioned snapshot from the exact computed totals', function () {
  var item = { id: 4, sku: 'RICE-4', name: 'Rice', hsn: '1006', price: 640, qty: 1 };
  var totals = pricing.computeTotals([item], 'SAVE10');
  var db = memoryDb({
    id: 4, sku: 'RICE-4', name: 'Rice', hsn: '1006', price: 640, stock: 10, reserved: 0
  });
  var response = placeOrderInMemory({ items: [{ id: 4, qty: 1 }], coupon: 'SAVE10' }, db);

  assert.equal(response.statusCode, 201);
  assert.deepEqual(response.body.pricingSnapshot, {
    version: 1,
    cgst: totals.cgst,
    sgst: totals.sgst,
    lines: totals.lines.map(function (line) {
      return {
        id: line.id,
        gstRate: line.gstRate,
        gstPercent: line.gstPercent,
        gross: line.gross,
        discount: line.discount,
        taxable: line.taxable,
        tax: line.tax,
        net: line.net
      };
    })
  });
  assert.equal(response.body.total, totals.total);
  assert.equal(response.body.subtotal, totals.subtotal);
  assert.equal(response.body.discount, totals.discount);
  assert.equal(response.body.tax, totals.tax);
});

test('invoice rendering uses the saved pricing snapshot after coupon and GST configuration changes', function () {
  var db = memoryDb({
    id: 5, sku: 'RICE-5', name: 'Rice', hsn: '1006', price: 640, stock: 10, reserved: 0
  });
  var response = placeOrderInMemory({ items: [{ id: 5, qty: 1 }], coupon: 'SAVE10' }, db);
  var before = invoice.render(response.body);
  var originalHsnRate = config.tax.hsnSlabs['1006'];
  var originalCoupon = Object.assign({}, config.coupons.SAVE10);

  try {
    config.tax.hsnSlabs['1006'] = 18;
    config.coupons.SAVE10.value = 25;
    config.coupons.SAVE10.maxDiscount = 500;
    config.coupons.SAVE10.active = false;

    var after = invoice.render(response.body);
    var figures = invoice.computeInvoiceFigures(response.body);

    assert.equal(after, before);
    assert.equal(figures.total, response.body.total);
    assert.equal(figures.tax, response.body.tax);
    assert.equal(figures.discount, response.body.discount);
    assert.equal(figures.rows[0].gstPercent, 5);
    assert.equal(figures.rows[0].lineTax, 28.8);
  } finally {
    config.tax.hsnSlabs['1006'] = originalHsnRate;
    config.coupons.SAVE10 = originalCoupon;
  }
});

test('historical invoice uses saved aggregates and marks unrecorded line GST unavailable', function () {
  var savedOrder = {
    id: 99,
    subtotal: 640,
    discount: 64,
    tax: 28.8,
    total: 604.8,
    coupon: 'SAVE10',
    items: [{ id: 6, name: 'Rice', hsn: '1006', price: 640, qty: 1 }]
  };
  var originalComputeTotals = pricing.computeTotals;
  var figures;
  var html;
  pricing.computeTotals = function () {
    throw new Error('Historical invoice must not calculate current pricing');
  };

  try {
    figures = invoice.computeInvoiceFigures(savedOrder);
    html = invoice.render(savedOrder);
  } finally {
    pricing.computeTotals = originalComputeTotals;
  }

  assert.deepEqual({
    subtotal: figures.subtotal,
    discount: figures.discount,
    tax: figures.tax,
    total: figures.total,
    cgst: figures.cgst,
    sgst: figures.sgst
  }, {
    subtotal: 640,
    discount: 64,
    tax: 28.8,
    total: 604.8,
    cgst: 14.4,
    sgst: 14.4
  });
  assert.equal(figures.rows[0].line, 640);
  assert.equal(figures.rows[0].gstPercent, null);
  assert.equal(figures.rows[0].lineTax, null);
  assert.equal((html.match(/Unavailable/g) || []).length, 2);
  assert.match(html, /Line-level GST details were not recorded for this historical order/);
  assert.match(html, /604\.80/);
});

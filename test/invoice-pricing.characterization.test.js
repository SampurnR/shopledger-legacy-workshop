var test = require('node:test');
var assert = require('node:assert/strict');

var invoice = require('../lib/invoice');
var orders = require('../lib/orders');
var pricing = require('../lib/pricing');
var reports = require('../lib/reports');

test('invoice uses the billed HSN GST slab when the order line has no gstRate', function () {
  var items = [{
    id: 1,
    name: 'Rice',
    sku: 'RICE-1KG',
    hsn: '1006',
    price: 600,
    qty: 1
  }];

  var billed = pricing.computeTotals(items, '');
  var printed = invoice.computeInvoiceFigures({ items: items, coupon: '' });

  assert.deepEqual(billed, {
    subtotal: 600,
    discount: 0,
    taxable: 600,
    tax: 30,
    cgst: 15,
    sgst: 15,
    total: 630,
    lines: [{
      id: 1,
      name: 'Rice',
      hsn: '1006',
      gstPercent: 5,
      gross: 600,
      discount: 0,
      taxable: 600,
      tax: 30,
      net: 630
    }]
  });
  assert.equal(printed.rows[0].gstPercent, 5);
  assert.equal(printed.tax, 30);
  assert.equal(printed.total, 630);
});

test('invoice applies WELCOME to taxable value before calculating GST', function () {
  var items = [{
    id: 1,
    name: 'Rice',
    sku: 'RICE-1KG',
    hsn: '1006',
    price: 600,
    qty: 1
  }];

  var billed = pricing.computeTotals(items, 'WELCOME');
  var printed = invoice.computeInvoiceFigures({ items: items, coupon: 'WELCOME' });

  assert.deepEqual({
    discount: billed.discount,
    tax: billed.tax,
    total: billed.total,
    line: billed.lines[0]
  }, {
    discount: 30,
    tax: 28.5,
    total: 598.5,
    line: {
      id: 1,
      name: 'Rice',
      hsn: '1006',
      gstPercent: 5,
      gross: 600,
      discount: 30,
      taxable: 570,
      tax: 28.5,
      net: 598.5
    }
  });
  assert.deepEqual({
    discount: printed.discount,
    tax: printed.tax,
    cgst: printed.cgst,
    sgst: printed.sgst,
    total: printed.total
  }, {
    discount: 30,
    tax: 28.5,
    cgst: 14.25,
    sgst: 14.25,
    total: 598.5
  });
});

test('an in-memory order reconciles to its billed total and GST', function () {
  var db = { nextOrderId: 1, orders: [] };
  var items = [{
    id: 1,
    name: 'Rice',
    sku: 'RICE-1KG',
    hsn: '1006',
    price: 600,
    qty: 1
  }];
  var billed = pricing.computeTotals(items, 'WELCOME');
  orders.add(db, {
    date: '2026-11-29',
    items: items,
    coupon: 'WELCOME',
    subtotal: billed.subtotal,
    discount: billed.discount,
    tax: billed.tax,
    total: billed.total
  });

  assert.deepEqual(reports.getGstReconciliation(db), {
    totalChecked: 1,
    mismatchCount: 0,
    totalDelta: 0,
    rows: [{
      orderId: 1,
      date: '2026-11-29',
      customer: 'Walk-in',
      coupon: 'WELCOME',
      ledgerSubtotal: 600,
      ledgerDiscount: 30,
      ledgerTax: 28.5,
      ledgerTotal: 598.5,
      invoiceDiscount: 30,
      invoiceTax: 28.5,
      invoiceTotal: 598.5,
      delta: 0,
      matched: true
    }]
  });
});

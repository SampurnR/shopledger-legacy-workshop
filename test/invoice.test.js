'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const invoice = require('../lib/invoice');
const pricing = require('../lib/pricing');

function item(id, name, price, qty, hsn, gstRate) {
  return { id, name, sku: `SKU-${id}`, price, qty, hsn, gstRate };
}

function calculate(items, coupon) {
  const order = { items, coupon };
  return {
    invoice: invoice.computeInvoiceFigures(order),
    billed: pricing.computeTotals(items, coupon)
  };
}

function totals(result) {
  return {
    subtotal: result.subtotal,
    discount: result.discount,
    tax: result.tax,
    cgst: result.cgst,
    sgst: result.sgst,
    total: result.total
  };
}

test('invoice matches checkout HSN GST and capped SAVE10 figures', function () {
  const items = [item(5, 'Groundnut Oil', 1120, 2, '1508', undefined)];
  const result = calculate(items, 'SAVE10');

  assert.deepStrictEqual(totals(result.invoice), {
    subtotal: 2240,
    discount: 150,
    tax: 104.5,
    cgst: 52.25,
    sgst: 52.25,
    total: 2194.5
  });
  assert.deepStrictEqual(totals(result.invoice), totals(result.billed));
  assert.deepStrictEqual(
    { gstPercent: result.invoice.rows[0].gstPercent, lineTax: result.invoice.rows[0].lineTax },
    { gstPercent: 5, lineTax: 104.5 }
  );
});

test('CURRENT BEHAVIOUR: #1001 mixed 5% and 12% items without a coupon', function () {
  const items = [
    item(1, 'Rice', 640, 1, '1006', 5),
    item(6, 'Ghee', 450, 1, '0405', 12)
  ];
  const result = calculate(items, '');

  assert.deepStrictEqual(totals(result.invoice), {
    subtotal: 1090,
    discount: 0,
    tax: 86,
    cgst: 43,
    sgst: 43,
    total: 1176
  });
  assert.deepStrictEqual(totals(result.invoice), totals(result.billed));
});

test('CURRENT BEHAVIOUR: #1002 SAVE10 discount and GST breakdown', function () {
  const items = [
    item(1, 'Rice', 640, 1, '1006', 5),
    item(2, 'Toor Dal', 165, 1, '0713', 5)
  ];
  const result = calculate(items, 'SAVE10');

  assert.deepStrictEqual(totals(result.invoice), {
    subtotal: 805,
    discount: 80.5,
    tax: 36.23,
    cgst: 18.12,
    sgst: 18.11,
    total: 760.73
  });
  assert.deepStrictEqual(totals(result.invoice), totals(result.billed));
});

test('CURRENT BEHAVIOUR: #1004 SAVE10 on ₹2,240 applies the ₹150 cap before tax', function () {
  const items = [item(12, 'Sherbet Concentrate', 1120, 2, '2106', 18)];
  const result = calculate(items, 'SAVE10');

  assert.deepStrictEqual(totals(result.invoice), {
    subtotal: 2240,
    discount: 150,
    tax: 376.2,
    cgst: 188.1,
    sgst: 188.1,
    total: 2466.2
  });
  assert.deepStrictEqual(totals(result.invoice), totals(result.billed));
});

test('CURRENT BEHAVIOUR: #1008 all 18% items without a coupon', function () {
  const items = [
    item(9, 'Coffee Blend', 310, 1, '0901', 18),
    item(12, 'Sherbet Concentrate', 180, 1, '2106', 18)
  ];
  const result = calculate(items, '');

  assert.deepStrictEqual(totals(result.invoice), {
    subtotal: 490,
    discount: 0,
    tax: 88.2,
    cgst: 44.1,
    sgst: 44.1,
    total: 578.2
  });
  assert.deepStrictEqual(totals(result.invoice), totals(result.billed));
});

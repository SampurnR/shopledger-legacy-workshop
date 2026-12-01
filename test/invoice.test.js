var test = require('node:test');
var assert = require('node:assert/strict');
var invoice = require('../lib/invoice');
var pricing = require('../lib/pricing');

var cases = [
  {
    name: '#1001 prints the checkout HSN rates for mixed GST items',
    order: {
      id: 1001,
      coupon: '',
      // Saved order lines can carry an HSN without a gstRate override.
      items: [
        { name: 'Rice', hsn: '1006', price: 100, qty: 2 },
        { name: 'Ghee', hsn: '0405', price: 300, qty: 1 }
      ]
    },
    invoiceAmounts: { subtotal: 500, discount: 0, tax: 46, cgst: 23, sgst: 23, total: 546 },
    invoiceLines: [{ gstPercent: 5, tax: 10 }, { gstPercent: 12, tax: 36 }],
    checkoutAmounts: { subtotal: 500, discount: 0, tax: 46, cgst: 23, sgst: 23, total: 546 },
    checkoutLines: [{ gstPercent: 5, tax: 10 }, { gstPercent: 12, tax: 36 }]
  },
  {
    name: '#1002 applies SAVE10 before calculating GST',
    order: {
      id: 1002,
      coupon: 'SAVE10',
      items: [{ name: 'Tea', hsn: '0902', price: 300, qty: 2 }]
    },
    invoiceAmounts: { subtotal: 600, discount: 60, tax: 97.2, cgst: 48.6, sgst: 48.6, total: 637.2 },
    invoiceLines: [{ gstPercent: 18, tax: 97.2 }],
    checkoutAmounts: { subtotal: 600, discount: 60, tax: 97.2, cgst: 48.6, sgst: 48.6, total: 637.2 },
    checkoutLines: [{ gstPercent: 18, tax: 97.2 }]
  },
  {
    name: '#1004 applies the SAVE10 cap on the invoice',
    order: {
      id: 1004,
      coupon: 'SAVE10',
      items: [{ name: 'Coffee', hsn: '0901', price: 560, qty: 4 }]
    },
    invoiceAmounts: { subtotal: 2240, discount: 150, tax: 376.2, cgst: 188.1, sgst: 188.1, total: 2466.2 },
    invoiceLines: [{ gstPercent: 18, tax: 376.2 }],
    checkoutAmounts: { subtotal: 2240, discount: 150, tax: 376.2, cgst: 188.1, sgst: 188.1, total: 2466.2 },
    checkoutLines: [{ gstPercent: 18, tax: 376.2 }]
  },
  {
    name: '#1008 matches checkout for 18% GST items without a coupon',
    order: {
      id: 1008,
      coupon: '',
      items: [
        { name: 'Tea', hsn: '0902', price: 150, qty: 2, gstRate: 18 },
        { name: 'Coffee', hsn: '0901', price: 200, qty: 1 }
      ]
    },
    invoiceAmounts: { subtotal: 500, discount: 0, tax: 90, cgst: 45, sgst: 45, total: 590 },
    invoiceLines: [{ gstPercent: 18, tax: 54 }, { gstPercent: 18, tax: 36 }],
    checkoutAmounts: { subtotal: 500, discount: 0, tax: 90, cgst: 45, sgst: 45, total: 590 },
    checkoutLines: [{ gstPercent: 18, tax: 54 }, { gstPercent: 18, tax: 36 }]
  }
];

function amounts(result) {
  return {
    subtotal: result.subtotal,
    discount: result.discount,
    tax: result.tax,
    cgst: result.cgst,
    sgst: result.sgst,
    total: result.total
  };
}

cases.forEach(function (example) {
  test('CURRENT BEHAVIOUR: ' + example.name, function () {
    var order = example.order;
    var printed = invoice.computeInvoiceFigures(order);
    var checkout = pricing.computeTotals(order.items, order.coupon);

    assert.deepEqual(amounts(printed), example.invoiceAmounts, 'invoice amounts');
    assert.deepEqual(printed.rows.map(function (row) {
      return { gstPercent: row.gstPercent, tax: row.lineTax };
    }), example.invoiceLines, 'invoice line GST');
    assert.deepEqual(amounts(checkout), example.checkoutAmounts, 'checkout amounts');
    assert.deepEqual(checkout.lines.map(function (line) {
      return { gstPercent: line.gstPercent, tax: line.tax };
    }), example.checkoutLines, 'checkout line GST');
  });
});

test('invoice matches checkout GST and totals for a mixed-slab cart with capped SAVE10', function () {
  var items = [
    { name: 'Rice', hsn: '1006', price: 500, qty: 2 },
    { name: 'Ghee', hsn: '0405', price: 620, qty: 2 }
  ];
  var coupon = 'SAVE10';
  var billed = pricing.computeTotals(items, coupon);
  var order = { items: items, coupon: coupon, total: billed.total };
  var printed = invoice.computeInvoiceFigures(order);

  assert.equal(billed.discount, 150);
  assert.deepEqual(amounts(printed), amounts(billed));
  assert.deepEqual(printed.rows.map(function (row) {
    return { gstPercent: row.gstPercent, tax: row.lineTax };
  }), [{ gstPercent: 5, tax: 46.65 }, { gstPercent: 12, tax: 138.84 }]);
});

var test = require('node:test');
var assert = require('node:assert/strict');

var invoice = require('../lib/invoice');
var pricing = require('../lib/pricing');

function item(name, price, qty, hsn) {
  return { name: name, price: price, qty: qty, hsn: hsn, gstRate: undefined };
}

function assertInvoiceMatchesCheckout(order, expected) {
  var invoiceFigures = invoice.computeInvoiceFigures(order);
  var checkoutFigures = pricing.computeTotals(order.items, order.coupon);

  assert.deepEqual(
    {
      subtotal: invoiceFigures.subtotal,
      discount: invoiceFigures.discount,
      tax: invoiceFigures.tax,
      cgst: invoiceFigures.cgst,
      sgst: invoiceFigures.sgst,
      total: invoiceFigures.total
    },
    {
      subtotal: checkoutFigures.subtotal,
      discount: checkoutFigures.discount,
      tax: checkoutFigures.tax,
      cgst: checkoutFigures.cgst,
      sgst: checkoutFigures.sgst,
      total: checkoutFigures.total
    }
  );
  assert.deepEqual(invoiceFigures, expected);
}

test('CURRENT BEHAVIOUR: #1001 invoice uses HSN slabs without a coupon', function () {
  assertInvoiceMatchesCheckout({
    coupon: '',
    items: [item('Tea', 140, 2, '0902'), item('Toor Dal', 165, 2, '0713')]
  }, {
    subtotal: 610, discount: 0, tax: 66.9, cgst: 33.45, sgst: 33.45, total: 676.9,
    rows: [
      { name: 'Tea', sku: '-', hsn: '0902', qty: 2, price: 140, gstPercent: 18, line: 280, lineTax: 50.4 },
      { name: 'Toor Dal', sku: '-', hsn: '0713', qty: 2, price: 165, gstPercent: 5, line: 330, lineTax: 16.5 }
    ]
  });
});

test('CURRENT BEHAVIOUR: #1002 invoice applies SAVE10 before HSN GST', function () {
  assertInvoiceMatchesCheckout({
    coupon: 'SAVE10',
    items: [item('Rice', 640, 1, '1006'), item('Sunflower Oil', 190, 2, '1512')]
  }, {
    subtotal: 1020, discount: 102, tax: 45.9, cgst: 22.95, sgst: 22.95, total: 963.9,
    rows: [
      { name: 'Rice', sku: '-', hsn: '1006', qty: 1, price: 640, gstPercent: 5, line: 640, lineTax: 28.8 },
      { name: 'Sunflower Oil', sku: '-', hsn: '1512', qty: 2, price: 190, gstPercent: 5, line: 380, lineTax: 17.1 }
    ]
  });
});

test('CURRENT BEHAVIOUR: #1004 invoice honours the SAVE10 ₹150 cap', function () {
  assertInvoiceMatchesCheckout({
    coupon: 'SAVE10',
    items: [item('Groundnut Oil', 1120, 2, '1508')]
  }, {
    subtotal: 2240, discount: 150, tax: 104.5, cgst: 52.25, sgst: 52.25, total: 2194.5,
    rows: [
      { name: 'Groundnut Oil', sku: '-', hsn: '1508', qty: 2, price: 1120, gstPercent: 5, line: 2240, lineTax: 104.5 }
    ]
  });
});

test('CURRENT BEHAVIOUR: #1008 invoice retains 18 percent GST without a coupon', function () {
  assertInvoiceMatchesCheckout({
    coupon: '',
    items: [item('Tea', 140, 1, '0902'), item('Kokum Sherbet', 180, 2, '2106')]
  }, {
    subtotal: 500, discount: 0, tax: 90, cgst: 45, sgst: 45, total: 590,
    rows: [
      { name: 'Tea', sku: '-', hsn: '0902', qty: 1, price: 140, gstPercent: 18, line: 140, lineTax: 25.2 },
      { name: 'Kokum Sherbet', sku: '-', hsn: '2106', qty: 2, price: 180, gstPercent: 18, line: 360, lineTax: 64.8 }
    ]
  });
});

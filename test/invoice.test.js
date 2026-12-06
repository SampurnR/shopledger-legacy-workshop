var test = require('node:test');
var assert = require('node:assert/strict');
var invoice = require('../lib/invoice');
var pricing = require('../lib/pricing');

test('non-coupon order uses HSN-specific GST slabs (5% and 12%), not flat 18%', function () {
  var order = {
    id: 2001,
    date: '28/12/2021',
    customer: 'Meera Joshi',
    paymentMode: 'khata',
    status: 'completed',
    coupon: '',
    items: [
      { id: 1, sku: 'GRN-001', name: 'Indrayani Basmati Rice 5kg', hsn: '1006', price: 640, qty: 1 },
      { id: 7, sku: 'DRY-001', name: 'A2 Gir Cow Ghee 500ml', hsn: '0405', price: 450, qty: 1 }
    ]
  };
  var expected = pricing.computeTotals(order.items, order.coupon);
  var fig = invoice.computeInvoiceFigures(order);
  assert.equal(fig.subtotal, 1090);
  assert.equal(fig.discount, 0);
  assert.equal(fig.tax, expected.tax);
  assert.equal(fig.total, expected.total);
  assert.equal(fig.rows[0].gstPercent, 5);
  assert.equal(fig.rows[1].gstPercent, 12);
});

test('SAVE10 coupon discount is applied before GST and matches checkout total', function () {
  var order = {
    id: 2002,
    date: '15/01/2022',
    customer: 'Anil Kulkarni',
    paymentMode: 'upi',
    status: 'completed',
    coupon: 'SAVE10',
    items: [
      { id: 1, sku: 'GRN-001', name: 'Indrayani Basmati Rice 5kg', hsn: '1006', price: 640, qty: 1 },
      { id: 4, sku: 'OIL-001', name: 'Cold-Pressed Sunflower Oil 1L', hsn: '1512', price: 190, qty: 2 }
    ]
  };
  var expected = pricing.computeTotals(order.items, order.coupon);
  var fig = invoice.computeInvoiceFigures(order);
  assert.equal(fig.subtotal, 1020);
  assert.equal(fig.discount, 102);
  assert.equal(fig.tax, 45.9);
  assert.equal(fig.total, 963.9);
  assert.equal(fig.total, expected.total);
});

test('SAVE10 enforces the ₹150 maxDiscount cap on high-value orders', function () {
  var order = {
    id: 2004,
    date: '30/01/2022',
    customer: 'Kalyani Foods (Wholesale)',
    paymentMode: 'khata',
    status: 'completed',
    coupon: 'SAVE10',
    items: [
      { id: 5, sku: 'OIL-002', name: 'Cold-Pressed Groundnut Oil 5L', hsn: '1508', price: 1120, qty: 2 }
    ]
  };
  var expected = pricing.computeTotals(order.items, order.coupon);
  var fig = invoice.computeInvoiceFigures(order);
  assert.equal(fig.subtotal, 2240);
  assert.equal(fig.discount, 150);
  assert.equal(fig.tax, 104.5);
  assert.equal(fig.total, 2194.5);
  assert.equal(fig.total, expected.total);
});

test('CGST + SGST always sum to total tax and render() omits mismatch banner when totals match', function () {
  var order = {
    id: 2008,
    date: '15/03/2022',
    customer: 'Walk-in',
    paymentMode: 'cash',
    status: 'completed',
    coupon: '',
    items: [
      { id: 9, sku: 'BEV-001', name: 'Assam CTC Masala Chai 250g', hsn: '0902', price: 140, qty: 1 },
      { id: 12, sku: 'BEV-003', name: 'Kokum Sherbet Concentrate 750ml', hsn: '2106', price: 180, qty: 2 }
    ],
    total: 590
  };
  var fig = invoice.computeInvoiceFigures(order);
  assert.equal(fig.subtotal, 500);
  assert.equal(fig.tax, 90);
  assert.equal(fig.cgst + fig.sgst, fig.tax);
  assert.equal(fig.total, 590);
  var html = invoice.render(order);
  assert.match(html, /INV-2008/);
  assert.doesNotMatch(html, /Accountant Reconciliation Notice/);
});

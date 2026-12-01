var assert = require('assert');
var inventory = require('../lib/inventory');
var orders = require('../lib/orders');
var pricing = require('../lib/pricing');
var invoice = require('../lib/invoice');
var ledger = require('../lib/ledger');

var passed = 0;

function test(name, run) {
  run();
  passed++;
  console.log('ok - ' + name);
}

test('allows selling exactly the last sellable unit', function () {
  var products = [{ id: 1, stock: 4, reserved: 3, name: 'Rice' }];
  assert.deepStrictEqual(inventory.check(products, [{ id: 1, qty: 1 }]), { ok: true });
  inventory.reserve(products, [{ id: 1, qty: 1 }]);
  assert.strictEqual(products[0].stock, 3);
  assert.strictEqual(inventory.getSellableStock(products[0]), 0);
});

test('aggregates duplicate cart lines before checking stock', function () {
  var products = [{ id: 1, stock: 3, reserved: 0, name: 'Rice' }];
  assert.strictEqual(inventory.check(products, [
    { id: 1, qty: 2 }, { id: 1, qty: 2 }
  ]).ok, false);
  assert.strictEqual(inventory.check(products, [
    { id: 1, qty: 1 }, { id: 1, qty: 2 }
  ]).ok, true);
});

test('cancellation restores stock once and supports legacy productId lines', function () {
  var db = {
    products: [{ id: 1, stock: 0, reserved: 0 }],
    orders: [{ id: 10, status: 'completed', items: [{ id: 1, qty: 2 }], total: 20 }],
    customers: []
  };
  assert.strictEqual(orders.cancel(db, 10, 'return').ok, true);
  assert.strictEqual(db.products[0].stock, 2);
  assert.strictEqual(orders.cancel(db, 10, 'again').ok, false);
  assert.strictEqual(db.products[0].stock, 2);
  inventory.release(db.products, [{ productId: 1, qty: 3 }]);
  assert.strictEqual(db.products[0].stock, 5);
});

test('cancelling a Khata order reverses the customer debit', function () {
  var customer = { id: 1, openingBalance: 10, totalBilled: 50, totalSettled: 0 };
  var db = {
    products: [{ id: 1, stock: 0, reserved: 0 }],
    customers: [customer],
    orders: [{ id: 11, status: 'completed', paymentMode: 'khata', customerId: 1,
      total: 25, items: [{ id: 1, qty: 1 }] }]
  };
  assert.strictEqual(orders.cancel(db, 11, 'void').ok, true);
  assert.strictEqual(customer.totalBilled, 25);
  assert.strictEqual(customer.balance, 35);
});

test('invoice tax lines and CGST/SGST match the amounts billed', function () {
  var items = [
    { id: 1, name: 'Grains', price: 640, qty: 1, hsn: '1006' },
    { id: 2, name: 'Tea', price: 140, qty: 2, hsn: '0902' }
  ];
  var totals = pricing.computeTotals(items, 'SAVE10');
  var order = {
    id: 20,
    items: items,
    coupon: 'SAVE10',
    subtotal: totals.subtotal,
    discount: totals.discount,
    tax: totals.tax,
    total: totals.total,
    taxBreakdown: totals.lines
  };
  var figures = invoice.computeInvoiceFigures(order);
  assert.strictEqual(figures.total, order.total);
  assert.strictEqual(figures.tax, order.tax);
  assert.strictEqual(figures.rows.reduce(function (sum, row) { return sum + row.lineTax; }, 0), order.tax);
  assert.strictEqual(figures.cgst + figures.sgst, order.tax);
});

test('legacy invoice line taxes reconcile to stored GST and invoice total', function () {
  var order = {
    id: 21,
    items: [
      { id: 1, name: 'Rice', price: 100, qty: 1, hsn: '1006' },
      { id: 2, name: 'Tea', price: 100, qty: 1, hsn: '0902' }
    ],
    subtotal: 200,
    discount: 0,
    tax: 23,
    total: 223
  };
  var figures = invoice.computeInvoiceFigures(order);
  assert.strictEqual(figures.total, 223);
  assert.strictEqual(figures.rows.reduce(function (sum, row) { return sum + row.lineTax; }, 0), 23);
  assert.strictEqual(figures.cgst + figures.sgst, 23);
});

test('settlements reject non-finite amounts without changing balances', function () {
  var customer = { id: 1, totalSettled: 0, totalBilled: 10, openingBalance: 0 };
  var db = { customers: [customer], settlements: [], nextSettlementId: 1 };
  assert.strictEqual(ledger.recordSettlement(db, 1, 'not-a-number', 'cash', '').ok, false);
  assert.strictEqual(customer.totalSettled, 0);
  assert.strictEqual(db.settlements.length, 0);
});

console.log('\n' + passed + ' tests passed');

var assert = require('assert');
var inventory = require('../lib/inventory');
var dates = require('../lib/dates');
var orders = require('../lib/orders');
var ledger = require('../lib/ledger');
var invoice = require('../lib/invoice');

function test(name, fn) {
  fn();
  process.stdout.write('ok - ' + name + '\n');
}

test('stock check allows exactly available quantity and rejects oversell', function () {
  var products = [{ id: 1, stock: 5, reserved: 1, name: 'Rice' }];
  assert.strictEqual(inventory.check(products, [{ id: 1, qty: 4 }]).ok, true);
  assert.strictEqual(inventory.check(products, [{ id: 1, qty: 5 }]).ok, false);
});

test('cancellation releases committed stock using item id', function () {
  var products = [{ id: 1, stock: 2, reserved: 0 }];
  inventory.release(products, [{ id: 1, qty: 3 }]);
  assert.strictEqual(products[0].stock, 5);
});

test('date key sorts and filters calendar dates correctly', function () {
  assert(dates.toDateKey('31/12/2025') > dates.toDateKey('01/01/2025'));
  var db = { orders: [{ id: 1, date: '31/12/2025' }, { id: 2, date: '01/01/2026' }] };
  assert.deepStrictEqual(orders.list(db, { from: '2026-01-01', to: '2026-01-31' }).map(function (o) { return o.id; }), [2]);
});

test('settlement converts strings to numbers and rejects nonnumeric and excess amounts', function () {
  var db = { customers: [{ id: 1, openingBalance: 0, totalBilled: 100, totalSettled: 0 }], nextSettlementId: 1 };
  var result = ledger.recordSettlement(db, 1, '25.50', 'upi', '');
  assert.strictEqual(result.ok, true);
  assert.strictEqual(db.customers[0].totalSettled, 25.5);
  assert.strictEqual(ledger.recordSettlement(db, 1, 'nope', 'upi', '').ok, false);
  assert.strictEqual(ledger.recordSettlement(db, 1, 100, 'upi', '').ok, false);
});

test('invoice uses saved order totals and HSN pricing breakdown', function () {
  var result = invoice.computeInvoiceFigures({
    items: [{ id: 1, name: 'Rice', sku: 'R1', hsn: '1006', price: 100, qty: 2 }],
    subtotal: 200, discount: 10, tax: 9.5, total: 199.5, coupon: '',
    lines: [{ gross: 200, discount: 10, taxable: 190, tax: 9.5, net: 199.5, gstPercent: 5 }]
  });
  assert.strictEqual(result.total, 199.5);
  assert.strictEqual(result.tax, 9.5);
  assert.strictEqual(result.rows[0].gstPercent, 5);
  assert.strictEqual(result.rows[0].taxable, 190);
});

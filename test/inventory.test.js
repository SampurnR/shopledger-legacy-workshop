var test = require('node:test');
var assert = require('node:assert/strict');
var inventory = require('../lib/inventory');
var orders = require('../lib/orders');

test('checkout accepts the last sellable units and preserves wholesale holds', function () {
  var products = [
    { id: 6, name: 'A2 Gir Cow Ghee 500ml', stock: 1, reserved: 0 },
    { id: 7, name: 'Byadgi Chilli Powder', stock: 4, reserved: 3 }
  ];
  var items = [{ id: 6, qty: 1 }, { id: 7, qty: 1 }];

  assert.deepEqual(inventory.check(products, items), { ok: true });
  inventory.reserve(products, items);
  assert.deepEqual(products.map(function (p) { return p.stock; }), [0, 3]);
  assert.deepEqual(products.map(function (p) { return p.reserved; }), [0, 3]);
  assert.deepEqual(products.map(inventory.getSellableStock), [0, 0]);
});

test('checkout rejects quantities above sellable stock, including across repeated lines', function () {
  var products = [{ id: 7, name: 'Byadgi Chilli Powder', stock: 4, reserved: 3 }];
  var expected = { ok: false, msg: 'Byadgi Chilli Powder is out of stock (1 sellable available)' };

  assert.deepEqual(inventory.check(products, [{ id: 7, qty: 2 }]), expected);
  assert.deepEqual(inventory.check(products, [{ id: 7, qty: 1 }, { id: '7', qty: 1 }]), expected);
  assert.equal(products[0].stock, 4);
  assert.equal(products[0].reserved, 3);
});

test('cancelling a pending order restores its physical stock once', function () {
  var db = {
    products: [
      { id: 6, stock: 0, reserved: 0 },
      { id: 4, stock: 3, reserved: 3 }
    ],
    orders: [{
      id: 1007,
      status: 'pending',
      items: [{ id: 6, qty: 2 }, { id: 4, qty: 2 }]
    }]
  };

  var result = orders.cancel(db, '1007');
  assert.equal(result.ok, true);
  assert.equal(result.order.status, 'cancelled');
  assert.deepEqual(db.products.map(inventory.getSellableStock), [2, 2]);
  assert.equal(orders.cancel(db, '1007').ok, false);
  assert.deepEqual(db.products, [
    { id: 6, stock: 2, reserved: 0 },
    { id: 4, stock: 5, reserved: 3 }
  ]);
});

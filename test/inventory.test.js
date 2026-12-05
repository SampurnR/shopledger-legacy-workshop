'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var inventory = require('../lib/inventory');
var orders = require('../lib/orders');

test('FIXED BEHAVIOUR: inventory.check accepts qty 1 when sellable stock is 1', function () {
  var products = [{ id: 1, name: 'Rice', stock: 1, reserved: 0 }];
  assert.deepEqual(inventory.check(products, [{ id: 1, qty: 1 }]), { ok: true });
});

test('CURRENT BEHAVIOUR: inventory.check also rejects qty 2 when sellable stock is 1', function () {
  var products = [{ id: 1, name: 'Rice', stock: 1, reserved: 0 }];
  assert.deepEqual(inventory.check(products, [{ id: 1, qty: 2 }]), {
    ok: false,
    msg: 'Rice is out of stock (1 sellable available)'
  });
});

test('CURRENT BEHAVIOUR: inventory.check accepts qty 0 when sellable stock is 1', function () {
  var products = [{ id: 1, name: 'Rice', stock: 1, reserved: 0 }];
  assert.deepEqual(inventory.check(products, [{ id: 1, qty: 0 }]), { ok: true });
});

test('FIXED BEHAVIOUR: stock 4 with reserved 3 has one sellable unit and allows qty 1', function () {
  var products = [{ id: 1, name: 'Rice', stock: 4, reserved: 3 }];
  assert.equal(inventory.getSellableStock(products[0]), 1);
  assert.deepEqual(inventory.check(products, [{ id: 1, qty: 1 }]), { ok: true });
});

test('FIXED BEHAVIOUR: cancelling a pending reserved order restores stock and preserves reserved', function () {
  var product = { id: 7, sku: 'RICE-007', name: 'Rice', hsn: '1006', price: 10, stock: 4, reserved: 3 };
  var line = { id: product.id, sku: product.sku, name: product.name, hsn: product.hsn, price: product.price, qty: 2 };
  var db = {
    products: [product],
    orders: [{ id: 21, status: 'pending', paymentMode: 'cash', items: [line], total: 20 }]
  };

  var before = { stock: product.stock, reserved: product.reserved };
  inventory.reserve(db.products, [line]);
  var afterReserve = { stock: product.stock, reserved: product.reserved };
  var result = orders.cancel(db, 21, 'test cancellation');
  var afterCancel = { stock: product.stock, reserved: product.reserved };

  assert.deepEqual(before, { stock: 4, reserved: 3 });
  assert.deepEqual(afterReserve, { stock: 2, reserved: 3 });
  assert.equal(result.ok, true);
  assert.equal(result.order.status, 'cancelled');
  assert.deepEqual(afterCancel, { stock: 4, reserved: 3 });
});

test('CURRENT BEHAVIOUR: a cancelled order cannot be cancelled a second time', function () {
  var db = {
    products: [{ id: 7, stock: 4, reserved: 3 }],
    orders: [{ id: 21, status: 'pending', paymentMode: 'cash', items: [{ id: 7, qty: 1 }], total: 10 }]
  };

  assert.equal(orders.cancel(db, 21, 'first').ok, true);
  var second = orders.cancel(db, 21, 'second');
  assert.equal(second.ok, false);
  assert.equal(second.error, 'Order #21 is already cancelled');
});

test('FIXED BEHAVIOUR: inventory.check allows exactly sellable stock and rejects more', function () {
  var products = [{ id: 1, name: 'Rice', stock: 4, reserved: 3 }];
  assert.deepEqual(inventory.check(products, [{ id: 1, qty: 1 }]), { ok: true });
  assert.equal(inventory.check(products, [{ id: 1, qty: 2 }]).ok, false);
});

test('FIXED BEHAVIOUR: inventory.check rejects duplicate lines whose combined qty exceeds sellable stock', function () {
  var products = [{ id: 1, name: 'Rice', stock: 4, reserved: 3 }];
  assert.equal(inventory.check(products, [{ id: 1, qty: 1 }, { id: 1, qty: 1 }]).ok, false);
});

test('FIXED BEHAVIOUR: cancelling a pending order restores stock exactly once', function () {
  var product = { id: 7, sku: 'RICE-007', name: 'Rice', hsn: '1006', price: 10, stock: 4, reserved: 3 };
  var line = { id: product.id, sku: product.sku, name: product.name, hsn: product.hsn, price: product.price, qty: 1 };
  var db = {
    products: [product],
    orders: [{ id: 22, status: 'pending', paymentMode: 'cash', items: [line], total: 10 }]
  };

  inventory.reserve(db.products, [line]);
  assert.equal(product.stock, 3);
  var first = orders.cancel(db, 22, 'test cancellation');
  assert.equal(first.ok, true);
  assert.equal(product.stock, 4);
  assert.equal(product.reserved, 3);

  var second = orders.cancel(db, 22, 'duplicate cancellation');
  assert.equal(second.ok, false);
  assert.equal(product.stock, 4);
  assert.equal(product.reserved, 3);
});

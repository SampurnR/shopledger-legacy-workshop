var assert = require('node:assert/strict');
var test = require('node:test');
var sample = require('../data/db.json');
var inventory = require('../lib/inventory');
var orders = require('../lib/orders');
var ledger = require('../lib/ledger');

['DRY-001', 'SPC-001'].forEach(function (sku) {
  test('sell the last available unit of ' + sku, function () {
    var db = structuredClone(sample);
    var product = db.products.find(function (p) { return p.sku === sku; });
    var reserved = product.reserved;
    var items = [{ id: product.id, qty: 1 }];
    assert.equal(inventory.getSellableStock(product), 1);
    assert.equal(inventory.check(db.products, items).ok, true);
    inventory.reserve(db.products, items);
    assert.equal(inventory.getSellableStock(product), 0);
    assert.equal(product.reserved, reserved);
    assert.equal(inventory.check(db.products, items).ok, false);
  });
});

test('check combined quantity across duplicate cart lines', function () {
  var products = [{ id: 1, name: 'Oil', stock: 5, reserved: 2 }];
  var items = [{ id: 1, qty: 1 }, { id: '1', qty: 2 }];
  assert.equal(inventory.check(products, items).ok, true);
  items[1].qty = 3;
  assert.equal(inventory.check(products, items).ok, false);
  assert.equal(inventory.check(products, [{ id: 1, qty: 4 }]).ok, false);
  assert.equal(products[0].stock, 5);
});

test('cancelling order #1007 restores physical stock exactly once', function () {
  var db = structuredClone(sample);
  assert.equal(orders.cancel(db, 1007).ok, true);
  assert.equal(orders.get(db, 1007).status, 'cancelled');
  assert.equal(orders.cancel(db, 1007).ok, false);

  orders.get(db, 1007).items.forEach(function (item) {
    var before = inventory.find(sample.products, item.id);
    var after = inventory.find(db.products, item.id);
    assert.equal(after.stock, before.stock + 2);
    assert.equal(after.reserved, before.reserved);
    assert.equal(inventory.getSellableStock(after), inventory.getSellableStock(before) + 2);
  });
});

test('cancelling a Khata order reverses its debit exactly once', function () {
  var db = structuredClone(sample);
  var customer = db.customers[0];
  var before = { totalBilled: customer.totalBilled, balance: customer.balance };
  assert.equal(ledger.chargeOrderToKhata(db, customer.id, 1).ok, true);
  assert.equal(customer.totalBilled, before.totalBilled + 1);
  assert.equal(customer.balance, before.balance + 1);
  var order = orders.add(db, { paymentMode: 'khata', customerId: customer.id, total: 1 });

  assert.equal(orders.cancel(db, order.id).ok, true);
  assert.equal(orders.cancel(db, order.id).ok, false);
  assert.equal(customer.totalBilled, before.totalBilled);
  assert.equal(customer.balance, before.balance);
});

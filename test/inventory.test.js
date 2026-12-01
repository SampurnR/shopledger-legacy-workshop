var assert = require('node:assert').strict;
var test = require('node:test');
var inventory = require('../lib/inventory');
var orders = require('../lib/orders');

function makeProduct(stock, reserved) {
  return {
    id: 1,
    sku: 'RICE-1',
    name: 'Rice',
    hsn: '1006',
    price: 100,
    stock: stock,
    reserved: reserved
  };
}

function makeLine(product, qty) {
  return {
    id: product.id,
    sku: product.sku,
    name: product.name,
    hsn: product.hsn,
    price: product.price,
    qty: qty
  };
}

function stockCounts(product) {
  return { stock: product.stock, reserved: product.reserved };
}

test('qty 1 is accepted with one sellable unit', function () {
  var product = makeProduct(1, 0);
  assert.deepEqual(inventory.check([product], [makeLine(product, 1)]), { ok: true });
});

test('CURRENT BEHAVIOUR: qty 2 is rejected with one sellable unit', function () {
  var product = makeProduct(1, 0);
  assert.deepEqual(inventory.check([product], [makeLine(product, 2)]), {
    ok: false,
    msg: 'Rice is out of stock (1 sellable available)'
  });
});

test('CURRENT BEHAVIOUR: qty 0 passes with one sellable unit', function () {
  var product = makeProduct(1, 0);
  assert.deepEqual(inventory.check([product], [makeLine(product, 0)]), { ok: true });
});

test('stock 4 and reserved 3 leave one sellable unit that can be sold', function () {
  var product = makeProduct(4, 3);
  assert.equal(inventory.getSellableStock(product), 1);
  assert.deepEqual(inventory.check([product], [makeLine(product, 1)]), { ok: true });
});

test('cancelling a pending order restores physical stock and preserves reservations', function () {
  var product = makeProduct(4, 1);
  var order = {
    id: 1001,
    status: 'pending',
    paymentMode: 'cash',
    items: [makeLine(product, 2)]
  };
  var db = { products: [product], orders: [] };
  var beforeOrder = stockCounts(product);

  inventory.reserve(db.products, order.items);
  var afterReserve = stockCounts(product);
  db.orders.push(order);

  var result = orders.cancel(db, order.id, 'Cancelled in test');
  var afterCancel = stockCounts(product);

  assert.equal(result.ok, true);
  assert.equal(order.status, 'cancelled');
  assert.deepEqual(beforeOrder, { stock: 4, reserved: 1 });
  assert.deepEqual(afterReserve, { stock: 2, reserved: 1 });
  assert.deepEqual(afterCancel, { stock: 4, reserved: 1 });
});

test('the last sellable unit can be bought and cancellation restores it exactly once', function () {
  var product = makeProduct(4, 3);
  var order = {
    id: 1001,
    status: 'pending',
    paymentMode: 'cash',
    items: [makeLine(product, 1)]
  };
  var db = { products: [product], orders: [order] };

  assert.equal(inventory.check(db.products, order.items).ok, true);
  assert.equal(inventory.check(db.products, order.items.concat(order.items)).ok, false);

  inventory.reserve(db.products, order.items);
  assert.deepEqual(stockCounts(product), { stock: 3, reserved: 3 });
  assert.equal(orders.cancel(db, order.id).ok, true);
  assert.deepEqual(stockCounts(product), { stock: 4, reserved: 3 });
  assert.equal(orders.cancel(db, order.id).ok, false);
  assert.deepEqual(stockCounts(product), { stock: 4, reserved: 3 });
});

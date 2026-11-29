const test = require('node:test');
const assert = require('node:assert/strict');
const orders = require('../lib/orders');
const inventory = require('../lib/inventory');

test('cancelling a pending order restores its stock and repeated cancellation does not restore it again', function () {
  const db = {
    nextOrderId: 2,
    products: [{ id: 7, stock: 4, reserved: 1 }],
    orders: [{
      id: 1,
      status: 'pending',
      paymentMode: 'cash',
      items: [{ id: 7, name: 'Rice', qty: 2 }],
      total: 20
    }]
  };

  const result = orders.cancel(db, 1, 'Customer changed mind');

  assert.equal(result.ok, true);
  assert.equal(result.order.status, 'cancelled');
  assert.equal(db.products[0].stock, 6);
  assert.equal(db.products[0].reserved, 1);
  assert.equal(inventory.getSellableStock(db.products[0]), 5);
  assert.equal(orders.cancel(db, 1, 'Customer changed mind').ok, false);
  assert.equal(db.products[0].stock, 6);
});

test('releasing a reserved item lowers the reservation without changing physical stock', function () {
  const products = [{ id: 7, stock: 8, reserved: 3 }];

  inventory.release(products, [{ productId: 7, qty: 2 }]);

  assert.equal(products[0].stock, 8);
  assert.equal(products[0].reserved, 1);
  assert.equal(inventory.getSellableStock(products[0]), 7);
});

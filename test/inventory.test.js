const assert = require('node:assert/strict');
const test = require('node:test');

const inventory = require('../lib/inventory');
const orders = require('../lib/orders');

test('selling exactly the remaining sellable stock succeeds', function () {
  const products = [
    { id: 1, name: 'A2 Gir Cow Ghee 500ml', stock: 4, reserved: 3 }
  ];
  const items = [{ id: 1, qty: 1 }];

  assert.deepEqual(inventory.check(products, items), { ok: true });
  inventory.reserve(products, items);
  assert.equal(inventory.getSellableStock(products[0]), 0);
});

test('cancelling an order restores its physical stock', function () {
  const db = {
    products: [{ id: 7, name: 'Rice', stock: 4, reserved: 0 }],
    orders: [{
      id: 1007,
      status: 'pending',
      paymentMode: 'cash',
      items: [{ id: 7, qty: 1 }]
    }]
  };

  const result = orders.cancel(db, 1007, 'Cancelled in test');

  assert.equal(result.ok, true);
  assert.equal(result.order.status, 'cancelled');
  assert.equal(db.products[0].stock, 5);
});

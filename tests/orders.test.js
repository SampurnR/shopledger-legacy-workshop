const assert = require('node:assert/strict');
const test = require('node:test');

const orders = require('../lib/orders');

test('cancelling an order restores its item quantities to physical stock once', () => {
  const db = {
    products: [{ id: 1, stock: 8, reserved: 2 }],
    orders: [{
      id: 1001,
      status: 'completed',
      paymentMode: 'cash',
      items: [{ id: 1, qty: 2 }],
      total: 20
    }]
  };

  const result = orders.cancel(db, 1001, 'Test cancellation');

  assert.equal(result.ok, true);
  assert.equal(db.products[0].stock, 10);
  assert.equal(db.products[0].reserved, 2);

  const repeated = orders.cancel(db, 1001, 'Repeated cancellation');

  assert.equal(repeated.ok, false);
  assert.equal(db.products[0].stock, 10);
});

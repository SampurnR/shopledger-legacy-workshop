var assert = require('assert');
var orders = require('../lib/orders');

var db = {
  products: [{ id: 7, name: 'Test item', stock: 8, reserved: 3 }],
  orders: [{ id: 42, status: 'completed', items: [{ id: 7, qty: 2 }] }]
};
var result = orders.cancel(db, 42, 'test');

assert.strictEqual(result.ok, true);
assert.strictEqual(db.products[0].stock, 10, 'cancel should restore sold units');
assert.strictEqual(db.products[0].reserved, 3, 'cancel should preserve unrelated reservations');

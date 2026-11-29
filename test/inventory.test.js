const test = require('node:test');
const assert = require('node:assert/strict');
const inventory = require('../lib/inventory');

test('selling exactly the remaining sellable stock succeeds', function () {
  const products = [{ id: 1, name: 'Tea', stock: 5, reserved: 2 }];

  const result = inventory.check(products, [{ id: 1, qty: 3 }]);

  assert.deepEqual(result, { ok: true });
});

test('selling more than the remaining sellable stock fails', function () {
  const products = [{ id: 1, name: 'Tea', stock: 5, reserved: 2 }];

  const result = inventory.check(products, [{ id: 1, qty: 4 }]);

  assert.deepEqual(result, {
    ok: false,
    msg: 'Tea is out of stock (3 sellable available)'
  });
});

test('sellable stock is physical stock minus reserved stock, floored at zero', function () {
  assert.equal(inventory.getSellableStock({ stock: 5, reserved: 2 }), 3);
  assert.equal(inventory.getSellableStock({ stock: 1, reserved: 4 }), 0);
});

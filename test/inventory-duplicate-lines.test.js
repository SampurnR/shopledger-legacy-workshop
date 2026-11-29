var assert = require('assert');
var inventory = require('../lib/inventory');

var products = [{ id: 7, name: 'Test item', stock: 10, reserved: 0 }];
var duplicateLines = [{ id: 7, qty: 6 }, { id: 7, qty: 6 }];

assert.deepStrictEqual(inventory.check(products, duplicateLines), {
  ok: false,
  msg: 'Test item is out of stock (10 sellable available)'
});
assert.strictEqual(products[0].stock, 10, 'stock check must not mutate inventory');

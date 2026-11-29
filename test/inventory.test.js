var assert = require('assert');
var inventory = require('../lib/inventory');
var orders = require('../lib/orders');
var store = require('../lib/store');

function runTest(name, fn) {
  fn();
  console.log('PASS: ' + name);
}

// 1. Can sell the last sellable unit when reserved === 0
runTest('Allows selling exact last sellable unit (reserved === 0)', function () {
  var products = [
    { id: 6, sku: 'DRY-001', name: 'A2 Gir Cow Ghee 500ml', stock: 1, reserved: 0 }
  ];
  var items = [{ id: 6, qty: 1 }];

  var checkRes = inventory.check(products, items);
  assert.strictEqual(checkRes.ok, true);

  inventory.reserve(products, items);
  assert.strictEqual(products[0].stock, 0);
  assert.strictEqual(products[0].reserved, 0);
  assert.strictEqual(inventory.getSellableStock(products[0]), 0);
});

// 2. Can sell the last sellable unit when reserved > 0, preserving reserved count
runTest('Allows selling exact last sellable unit (reserved > 0) and preserves reserved', function () {
  var products = [
    { id: 11, sku: 'SPC-001', name: 'Byadgi Kashmiri Chilli Powder 500g', stock: 4, reserved: 3 }
  ];
  var items = [{ id: 11, qty: 1 }];

  assert.strictEqual(inventory.getSellableStock(products[0]), 1);
  var checkRes = inventory.check(products, items);
  assert.strictEqual(checkRes.ok, true);

  inventory.reserve(products, items);
  assert.strictEqual(products[0].stock, 3);
  assert.strictEqual(products[0].reserved, 3);
  assert.strictEqual(inventory.getSellableStock(products[0]), 0);
});

// 3. Rejects quantity exceeding sellable stock
runTest('Rejects order quantity exceeding sellable stock', function () {
  var products = [
    { id: 11, sku: 'SPC-001', name: 'Byadgi Kashmiri Chilli Powder 500g', stock: 4, reserved: 3 }
  ];

  var checkRes = inventory.check(products, [{ id: 11, qty: 2 }]);
  assert.strictEqual(checkRes.ok, false);
  assert.ok(checkRes.msg.indexOf('1 sellable available') !== -1);
});

// 4. inventory.release restores p.stock using item.id and supports productId fallback
runTest('inventory.release restores physical stock via id and productId fallback without mutating reserved', function () {
  var products = [
    { id: 6, sku: 'DRY-001', name: 'A2 Gir Cow Ghee 500ml', stock: 1, reserved: 0 },
    { id: 4, sku: 'OIL-001', name: 'Cold-Pressed Sunflower Oil 1L', stock: 22, reserved: 4 }
  ];

  inventory.release(products, [
    { id: 6, qty: 2 },
    { productId: 4, qty: 3 }
  ]);

  assert.strictEqual(products[0].stock, 3);
  assert.strictEqual(products[0].reserved, 0);
  assert.strictEqual(products[1].stock, 25);
  assert.strictEqual(products[1].reserved, 4);
});

// 5. orders.cancel restores stock once and blocks repeated cancellation
runTest('orders.cancel restores stock on first cancel and blocks repeated cancellation', function () {
  var db = JSON.parse(JSON.stringify(store.read()));
  var gheeBefore = inventory.find(db.products, 6).stock;
  var oilBefore = inventory.find(db.products, 4).stock;
  var oilReservedBefore = inventory.find(db.products, 4).reserved;

  // Order #1007 has 2x id:6 and 2x id:4
  var firstCancel = orders.cancel(db, 1007, 'Customer cancelled');
  assert.strictEqual(firstCancel.ok, true);
  assert.strictEqual(firstCancel.order.status, 'cancelled');
  assert.strictEqual(inventory.find(db.products, 6).stock, gheeBefore + 2);
  assert.strictEqual(inventory.find(db.products, 4).stock, oilBefore + 2);
  assert.strictEqual(inventory.find(db.products, 4).reserved, oilReservedBefore);

  // Second cancel attempt must fail and not restore stock again
  var secondCancel = orders.cancel(db, 1007, 'Duplicate cancel');
  assert.strictEqual(secondCancel.ok, false);
  assert.strictEqual(inventory.find(db.products, 6).stock, gheeBefore + 2);
  assert.strictEqual(inventory.find(db.products, 4).stock, oilBefore + 2);
});

console.log('All inventory regression tests passed.');

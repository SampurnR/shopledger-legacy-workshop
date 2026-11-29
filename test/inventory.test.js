const test = require('node:test');
const assert = require('node:assert/strict');

const inventory = require('../lib/inventory');
const orders = require('../lib/orders');

function product() {
  return {
    id: 7,
    sku: 'TEST-007',
    name: 'Test product',
    hsn: '1006',
    price: 25,
    stock: 4,
    reserved: 3
  };
}

test('CURRENT BEHAVIOUR: stock 4 minus reserved 3 is one sellable unit and qty 1 passes', () => {
  const p = product();
  assert.equal(inventory.getSellableStock(p), 1);
  assert.deepEqual(inventory.check([p], [{ id: p.id, qty: 1 }]), { ok: true });
});

test('CURRENT BEHAVIOUR: qty 2 is rejected when only one unit is sellable', () => {
  const p = product();
  assert.deepEqual(inventory.check([p], [{ id: p.id, qty: 2 }]), {
    ok: false,
    msg: 'Test product is out of stock (1 sellable available)'
  });
});

test('CURRENT BEHAVIOUR: qty 0 passes inventory.check when one unit is sellable', () => {
  const p = product();
  assert.deepEqual(inventory.check([p], [{ id: p.id, qty: 0 }]), { ok: true });
});

test('CURRENT BEHAVIOUR: cancelling a pending order restores stock and leaves reserved unchanged', () => {
  const p = product();
  // Match the saved line-item shape in routes/orders.js: id, sku, name, hsn, price, qty.
  const item = {
    id: p.id,
    sku: p.sku,
    name: p.name,
    hsn: p.hsn,
    price: p.price,
    qty: 1
  };
  const db = {
    products: [p],
    orders: [{
      id: 1001,
      status: 'pending',
      paymentMode: 'cash',
      customerId: null,
      items: [item],
      total: 25
    }]
  };
  const stockAndReserved = () => ({ stock: p.stock, reserved: p.reserved });

  const beforeOrder = stockAndReserved();
  inventory.reserve(db.products, db.orders[0].items);
  const afterReserve = stockAndReserved();
  const result = orders.cancel(db, 1001, 'Test cancellation');
  const afterCancel = stockAndReserved();

  assert.deepEqual(beforeOrder, { stock: 4, reserved: 3 });
  assert.deepEqual(afterReserve, { stock: 3, reserved: 3 });
  assert.deepEqual(afterCancel, { stock: 4, reserved: 3 });
  assert.equal(result.ok, true);
  assert.equal(result.order.status, 'cancelled');
  assert.equal(result.order.cancelReason, 'Test cancellation');
});

test('last sellable unit can be bought and cancellation restores stock exactly once', () => {
  const p = product();
  const item = {
    id: p.id,
    sku: p.sku,
    name: p.name,
    hsn: p.hsn,
    price: p.price,
    qty: 1
  };
  const db = {
    products: [p],
    orders: [{
      id: 1002,
      status: 'pending',
      paymentMode: 'cash',
      customerId: null,
      items: [item],
      total: 25
    }]
  };

  const check = inventory.check(db.products, [item]);
  inventory.reserve(db.products, [item]);
  const afterReserve = { stock: p.stock, reserved: p.reserved };
  const firstCancel = orders.cancel(db, 1002, 'Test cancellation');
  const afterCancel = { stock: p.stock, reserved: p.reserved };
  const secondCancel = orders.cancel(db, 1002, 'Repeat cancellation');

  assert.deepEqual({
    check,
    afterReserve,
    afterCancel,
    afterSecondCancel: { stock: p.stock, reserved: p.reserved },
    firstCancelOk: firstCancel.ok,
    secondCancelOk: secondCancel.ok
  }, {
    check: { ok: true },
    afterReserve: { stock: 3, reserved: 3 },
    afterCancel: { stock: 4, reserved: 3 },
    afterSecondCancel: { stock: 4, reserved: 3 },
    firstCancelOk: true,
    secondCancelOk: false
  });
});

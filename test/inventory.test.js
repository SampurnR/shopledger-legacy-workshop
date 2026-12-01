const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

const inventory = require('../lib/inventory');
const orders = require('../lib/orders');

const SEED_DB_PATH = path.join(__dirname, '..', 'data', 'db.json');

function createTestServer() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shopledger-inv-'));
  const tmpDb = path.join(tmpDir, 'db.json');
  const seed = JSON.parse(fs.readFileSync(SEED_DB_PATH, 'utf8'));
  seed.cartReservations = {};
  fs.writeFileSync(tmpDb, JSON.stringify(seed, null, 2));
  process.env.SHOPLEDGER_DB_FILE = tmpDb;

  const app = require('../server');
  const server = http.createServer(app);
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        baseUrl: `http://127.0.0.1:${addr.port}`,
        tmpDb,
        close: () =>
          new Promise((done) => {
            server.close(() => {
              delete process.env.SHOPLEDGER_DB_FILE;
              fs.rmSync(tmpDir, { recursive: true, force: true });
              done();
            });
          })
      });
    });
  });
}

async function api(baseUrl, method, urlPath, body) {
  const res = await fetch(baseUrl + urlPath, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch (e) {
    data = text;
  }
  return { status: res.status, data };
}

test('Issue #2/#435: can sell exact last sellable unit and rejects quantity exceeding sellable', async () => {
  const srv = await createTestServer();
  try {
    // DRY-001 (id 6): stock 1, reserved 0 => sellable 1. Qty 2 must fail.
    const over = await api(srv.baseUrl, 'POST', '/api/orders', {
      items: [{ id: 6, qty: 2 }],
      paymentMode: 'cash'
    });
    assert.equal(over.status, 409);
    assert.match(over.data.error, /1 sellable available/);

    // Duplicate line items for same SKU summing > sellable must also fail.
    const splitOver = await api(srv.baseUrl, 'POST', '/api/orders', {
      items: [{ id: 6, qty: 1 }, { id: 6, qty: 1 }],
      paymentMode: 'cash'
    });
    assert.equal(splitOver.status, 409);

    // Qty 1 (exact remaining sellable unit) must succeed.
    const exact1 = await api(srv.baseUrl, 'POST', '/api/orders', {
      items: [{ id: 6, qty: 1 }],
      paymentMode: 'cash'
    });
    assert.equal(exact1.status, 201);

    // SPC-001 (id 11): stock 4, reserved 3 => sellable 1. Qty 1 must succeed and leave 3 reserved, 0 sellable.
    const exact2 = await api(srv.baseUrl, 'POST', '/api/orders', {
      items: [{ id: 11, qty: 1 }],
      paymentMode: 'cash'
    });
    assert.equal(exact2.status, 201);

    const products = await api(srv.baseUrl, 'GET', '/api/products');
    const ghee = products.data.find((p) => p.id === 6);
    const chilli = products.data.find((p) => p.id === 11);
    assert.equal(ghee.stock, 0);
    assert.equal(ghee.sellable, 0);
    assert.equal(chilli.stock, 3);
    assert.equal(chilli.reserved, 3);
    assert.equal(chilli.sellable, 0);

    // Subsequent order for depleted item must be rejected and stock must never go negative.
    const afterDepleted = await api(srv.baseUrl, 'POST', '/api/orders', {
      items: [{ id: 11, qty: 1 }],
      paymentMode: 'cash'
    });
    assert.equal(afterDepleted.status, 409);

    const dbAfter = JSON.parse(fs.readFileSync(srv.tmpDb, 'utf8'));
    for (const p of dbAfter.products) {
      assert.ok(p.stock >= 0, `Stock for ${p.sku} must never be negative`);
    }
  } finally {
    await srv.close();
  }
});

test('Issue #2/#435: cancelling pending Order #1007 restores physical stock and prevents repeated restoration', async () => {
  const srv = await createTestServer();
  try {
    // Before cancel: DRY-001 (id 6) stock=1, OIL-001 (id 4) stock=22, reserved=4
    const cancel1 = await api(srv.baseUrl, 'POST', '/api/orders/1007/cancel', {
      reason: 'Customer cancelled'
    });
    assert.equal(cancel1.status, 200);
    assert.equal(cancel1.data.status, 'cancelled');

    const products = await api(srv.baseUrl, 'GET', '/api/products');
    const ghee = products.data.find((p) => p.id === 6);
    const oil = products.data.find((p) => p.id === 4);
    assert.equal(ghee.stock, 3);
    assert.equal(ghee.sellable, 3);
    assert.equal(oil.stock, 24);
    assert.equal(oil.reserved, 4);
    assert.equal(oil.sellable, 20);

    // Suresh Deshmukh (id 4) had ₹1407.00 reversed from totalBilled (1407 -> 0)
    const custRes = await api(srv.baseUrl, 'GET', '/api/customers');
    const suresh = custRes.data.customers.find((c) => c.id === 4);
    assert.equal(suresh.totalBilled, 0);
    assert.equal(suresh.balance, 200); // 1200 opening + 0 billed - 1000 settled

    // Repeated cancellation must be rejected and must not restore stock again
    const cancel2 = await api(srv.baseUrl, 'POST', '/api/orders/1007/cancel', {
      reason: 'Duplicate cancel'
    });
    assert.equal(cancel2.status, 400);

    const productsAfter = await api(srv.baseUrl, 'GET', '/api/products');
    assert.equal(productsAfter.data.find((p) => p.id === 6).stock, 3);
    assert.equal(productsAfter.data.find((p) => p.id === 4).stock, 24);
  } finally {
    await srv.close();
  }
});

test('Issue #2 unit: inventory.reserve never goes negative and orders.cancel restores via id or productId', () => {
  const products = [
    { id: 1, name: 'Test A', stock: 2, reserved: 1 },
    { id: 2, name: 'Test B', stock: 5, reserved: 0 }
  ];
  assert.equal(inventory.check(products, [{ id: 1, qty: 1 }]).ok, true);
  assert.equal(inventory.check(products, [{ id: 1, qty: 2 }]).ok, false);

  inventory.reserve(products, [{ id: 1, qty: 5 }]);
  assert.equal(products[0].stock, 1); // clamped to reserved floor

  const db = {
    products: [{ id: 2, name: 'Test B', stock: 3, reserved: 0 }],
    orders: [
      {
        id: 2001,
        status: 'pending',
        paymentMode: 'cash',
        items: [{ id: 2, qty: 2 }],
        total: 100
      }
    ],
    customers: []
  };
  const res = orders.cancel(db, 2001, 'test');
  assert.equal(res.ok, true);
  assert.equal(db.products[0].stock, 5);
  assert.equal(orders.cancel(db, 2001, 'again').ok, false);
  assert.equal(db.products[0].stock, 5);
});

test('Issue #2 regression: placing an order for last unit and then cancelling restores sellable stock to 1', async () => {
  const srv = await createTestServer();
  try {
    const placeRes = await api(srv.baseUrl, 'POST', '/api/orders', {
      items: [{ id: 6, qty: 1 }],
      customerId: 3,
      paymentMode: 'khata',
      status: 'pending'
    });
    assert.equal(placeRes.status, 201);

    const depletedRes = await api(srv.baseUrl, 'GET', '/api/products');
    assert.equal(depletedRes.data.find((p) => p.id === 6).sellable, 0);

    const cancelRes = await api(srv.baseUrl, 'POST', `/api/orders/${placeRes.data.id}/cancel`, {
      reason: 'Restore last unit'
    });
    assert.equal(cancelRes.status, 200);

    const restoredRes = await api(srv.baseUrl, 'GET', '/api/products');
    assert.equal(restoredRes.data.find((p) => p.id === 6).stock, 1);
    assert.equal(restoredRes.data.find((p) => p.id === 6).sellable, 1);

    const custRes = await api(srv.baseUrl, 'GET', '/api/customers');
    assert.equal(custRes.data.customers.find((c) => c.id === 3).balance, 0);
  } finally {
    await srv.close();
  }
});

test('Issue #2/#435 HTTP: rejects zero-stock items, handles multi-product orders atomically, and prevents duplicate/non-deducted restoration', async () => {
  const srv = await createTestServer();
  try {
    // 1. Zero physical stock (GRN-004 id 10: stock 0, reserved 0) must be rejected
    const zeroRes = await api(srv.baseUrl, 'POST', '/api/orders', {
      items: [{ id: 10, qty: 1 }],
      paymentMode: 'cash'
    });
    assert.equal(zeroRes.status, 409);
    assert.match(zeroRes.data.error, /0 sellable available/);

    // 2. Multi-product order where one product exceeds stock must fail without deducting others
    const badMulti = await api(srv.baseUrl, 'POST', '/api/orders', {
      items: [
        { id: 2, qty: 3 },  // Unpolished Toor Dal: stock 28
        { id: 11, qty: 2 }  // Byadgi Chilli: stock 4, reserved 3 => sellable 1
      ],
      paymentMode: 'cash'
    });
    assert.equal(badMulti.status, 409);

    const prodsAfterFail = await api(srv.baseUrl, 'GET', '/api/products');
    assert.equal(prodsAfterFail.data.find((p) => p.id === 2).stock, 28);
    assert.equal(prodsAfterFail.data.find((p) => p.id === 11).stock, 4);

    // 3. Valid multi-product order deducts all items, and cancellation restores all items
    const goodMulti = await api(srv.baseUrl, 'POST', '/api/orders', {
      items: [
        { id: 2, qty: 3 }, // 28 -> 25
        { id: 5, qty: 2 }, // stock 9, reserved 1 => 9 -> 7
        { id: 6, qty: 1 }  // stock 1 => 1 -> 0
      ],
      paymentMode: 'cash'
    });
    assert.equal(goodMulti.status, 201);

    const prodsAfterBuy = await api(srv.baseUrl, 'GET', '/api/products');
    assert.equal(prodsAfterBuy.data.find((p) => p.id === 2).stock, 25);
    assert.equal(prodsAfterBuy.data.find((p) => p.id === 5).stock, 7);
    assert.equal(prodsAfterBuy.data.find((p) => p.id === 6).stock, 0);

    const cancelMulti = await api(srv.baseUrl, 'POST', `/api/orders/${goodMulti.data.id}/cancel`, {
      reason: 'Multi-product return'
    });
    assert.equal(cancelMulti.status, 200);
    assert.equal(cancelMulti.data.stockRestored, true);

    const prodsAfterCancel = await api(srv.baseUrl, 'GET', '/api/products');
    assert.equal(prodsAfterCancel.data.find((p) => p.id === 2).stock, 28);
    assert.equal(prodsAfterCancel.data.find((p) => p.id === 5).stock, 9);
    assert.equal(prodsAfterCancel.data.find((p) => p.id === 5).reserved, 1);
    assert.equal(prodsAfterCancel.data.find((p) => p.id === 6).stock, 1);

    // Repeat cancel rejected, stock stays unchanged
    const repeatCancel = await api(srv.baseUrl, 'POST', `/api/orders/${goodMulti.data.id}/cancel`, {});
    assert.equal(repeatCancel.status, 400);
    const prodsAfterRepeat = await api(srv.baseUrl, 'GET', '/api/products');
    assert.equal(prodsAfterRepeat.data.find((p) => p.id === 2).stock, 28);
  } finally {
    await srv.close();
  }

  // 4. Unit guard: order with stockDeducted=false or stockRestored=true does not restore stock
  const db = {
    nextOrderId: 5001,
    products: [{ id: 1, name: 'Test', stock: 10, reserved: 0 }],
    orders: [],
    customers: []
  };
  const noDeduct = orders.add(db, {
    items: [{ id: 1, qty: 3 }],
    paymentMode: 'cash',
    status: 'pending',
    total: 100,
    stockDeducted: false
  });
  assert.equal(orders.cancel(db, noDeduct.id, 'no-op').ok, true);
  assert.equal(db.products[0].stock, 10);
});

test('Issue #2/#435 Bug 2 exact example: stock 10 -> order 3 (stock 7) -> cancel (stock 10) -> repeat cancel stays 10', async () => {
  const srv = await createTestServer();
  try {
    // Seed a product with stock = 10 in the temp DB
    const db = JSON.parse(fs.readFileSync(srv.tmpDb, 'utf8'));
    db.products.push({
      id: 99,
      sku: 'TST-010',
      name: 'Bug 2 Test Item',
      category: 'Staples & Grains',
      unit: 'pkt',
      hsn: '1006',
      price: 100,
      stock: 10,
      reserved: 0,
      reorderLevel: 5
    });
    fs.writeFileSync(srv.tmpDb, JSON.stringify(db, null, 2));

    // Customer places an order for 3 units => stock becomes 7
    const placeRes = await api(srv.baseUrl, 'POST', '/api/orders', {
      items: [{ id: 99, qty: 3 }],
      paymentMode: 'cash',
      status: 'pending'
    });
    assert.equal(placeRes.status, 201);

    const afterOrder = await api(srv.baseUrl, 'GET', '/api/products');
    assert.equal(afterOrder.data.find((p) => p.id === 99).stock, 7);

    // Eligible order is cancelled => stock returns to 10
    const cancel1 = await api(srv.baseUrl, 'POST', `/api/orders/${placeRes.data.id}/cancel`, {
      reason: 'Customer cancelled'
    });
    assert.equal(cancel1.status, 200);
    assert.equal(cancel1.data.status, 'cancelled');
    assert.equal(cancel1.data.stockRestored, true);

    const afterCancel1 = await api(srv.baseUrl, 'GET', '/api/products');
    assert.equal(afterCancel1.data.find((p) => p.id === 99).stock, 10);

    // Cancelling the same order again must fail and must NOT restore stock again
    const cancel2 = await api(srv.baseUrl, 'POST', `/api/orders/${placeRes.data.id}/cancel`, {
      reason: 'Duplicate cancel'
    });
    assert.equal(cancel2.status, 400);

    const afterCancel2 = await api(srv.baseUrl, 'GET', '/api/products');
    assert.equal(afterCancel2.data.find((p) => p.id === 99).stock, 10);
  } finally {
    await srv.close();
  }
});

test('Issue #2/#435 Cart Reservations: dynamic sellable stock on add, increase, decrease, remove, clear, checkout, and cancel', async () => {
  const srv = await createTestServer();
  try {
    const db = JSON.parse(fs.readFileSync(srv.tmpDb, 'utf8'));
    db.products.push({
      id: 100,
      sku: 'CRT-010',
      name: 'Dynamic Cart Item',
      category: 'Staples & Grains',
      unit: 'pkt',
      hsn: '1006',
      price: 100,
      stock: 10,
      reserved: 0,
      reorderLevel: 3
    });
    fs.writeFileSync(srv.tmpDb, JSON.stringify(db, null, 2));

    // 1. Initial Inventory: Physical = 10, Sellable = 10
    let prods = await api(srv.baseUrl, 'GET', '/api/products');
    let item = prods.data.find((p) => p.id === 100);
    assert.equal(item.stock, 10);
    assert.equal(item.sellable, 10);
    assert.equal(item.remainingLabel, '10 items available');

    // 2. Add 2 units to cart => Sellable becomes 8
    const add2 = await api(srv.baseUrl, 'POST', '/api/cart/item', { cartId: 'cart-A', productId: 100, qty: 2 });
    assert.equal(add2.status, 200);
    assert.equal(add2.data.sellable, 8);
    assert.equal(add2.data.products.find((p) => p.id === 100).remainingLabel, '8 items remaining');

    // Add 3 more units (total 5) => Sellable becomes 5
    const add3More = await api(srv.baseUrl, 'POST', '/api/cart/item', { cartId: 'cart-A', productId: 100, qty: 5 });
    assert.equal(add3More.status, 200);
    assert.equal(add3More.data.sellable, 5);
    assert.equal(add3More.data.products.find((p) => p.id === 100).cartReserved, 5);

    // Reject exceeding available stock (qty 11 > 10) and reject negative qty
    const overCart = await api(srv.baseUrl, 'POST', '/api/cart/item', { cartId: 'cart-A', productId: 100, qty: 11 });
    assert.equal(overCart.status, 409);
    const negCart = await api(srv.baseUrl, 'POST', '/api/cart/item', { cartId: 'cart-A', productId: 100, qty: -1 });
    assert.equal(negCart.status, 400);

    // 3. Remove 2 units (5 -> 3) => Sellable increases from 5 to 7
    const dec2 = await api(srv.baseUrl, 'POST', '/api/cart/item', { cartId: 'cart-A', productId: 100, qty: 3 });
    assert.equal(dec2.status, 200);
    assert.equal(dec2.data.sellable, 7);
    assert.equal(dec2.data.products.find((p) => p.id === 100).remainingLabel, '7 items remaining');

    // Remove entire product from cart => all reserved units released (Sellable = 10)
    const delItem = await api(srv.baseUrl, 'DELETE', '/api/cart/cart-A/items/100');
    assert.equal(delItem.status, 200);
    assert.equal(delItem.data.products.find((p) => p.id === 100).sellable, 10);
    assert.equal(delItem.data.products.find((p) => p.id === 100).cartReserved, 0);

    // Clear cart releases all reservations across products
    await api(srv.baseUrl, 'POST', '/api/cart/item', { cartId: 'cart-A', productId: 100, qty: 4 });
    const cleared = await api(srv.baseUrl, 'DELETE', '/api/cart/cart-A');
    assert.equal(cleared.status, 200);
    assert.equal(cleared.data.products.find((p) => p.id === 100).sellable, 10);

    // 4. Checkout converts cart reservation into physical stock deduction without double-deduction
    await api(srv.baseUrl, 'POST', '/api/cart/item', { cartId: 'cart-A', productId: 100, qty: 3 });
    prods = await api(srv.baseUrl, 'GET', '/api/products');
    assert.equal(prods.data.find((p) => p.id === 100).sellable, 7);

    const orderRes = await api(srv.baseUrl, 'POST', '/api/orders', {
      cartId: 'cart-A',
      items: [{ id: 100, qty: 3 }],
      paymentMode: 'cash',
      status: 'pending'
    });
    assert.equal(orderRes.status, 201);

    prods = await api(srv.baseUrl, 'GET', '/api/products');
    item = prods.data.find((p) => p.id === 100);
    assert.equal(item.stock, 7);
    assert.equal(item.cartReserved, 0);
    assert.equal(item.sellable, 7);

    // 5. Cancellation restores physical and sellable stock back to 10; duplicate cancel blocked
    const cancel1 = await api(srv.baseUrl, 'POST', `/api/orders/${orderRes.data.id}/cancel`, {});
    assert.equal(cancel1.status, 200);
    prods = await api(srv.baseUrl, 'GET', '/api/products');
    item = prods.data.find((p) => p.id === 100);
    assert.equal(item.stock, 10);
    assert.equal(item.sellable, 10);

    const cancel2 = await api(srv.baseUrl, 'POST', `/api/orders/${orderRes.data.id}/cancel`, {});
    assert.equal(cancel2.status, 400);
    prods = await api(srv.baseUrl, 'GET', '/api/products');
    assert.equal(prods.data.find((p) => p.id === 100).stock, 10);
  } finally {
    await srv.close();
  }
});

test('Issue #2/#435 Multi-customer & abandoned cart: two customers cannot reserve or buy same last unit, and expired carts release stock', async () => {
  const srv = await createTestServer();
  try {
    // DRY-001 (id 6) has stock 1, reserved 0 => sellable 1
    // Customer A reserves the last unit in cart-A
    const custAReserve = await api(srv.baseUrl, 'POST', '/api/cart/item', {
      cartId: 'cust-A',
      productId: 6,
      qty: 1
    });
    assert.equal(custAReserve.status, 200);
    assert.equal(custAReserve.data.sellable, 0);
    assert.equal(custAReserve.data.products.find((p) => p.id === 6).remainingLabel, 'Out of stock');

    // Customer B cannot reserve the same last unit
    const custBReserve = await api(srv.baseUrl, 'POST', '/api/cart/item', {
      cartId: 'cust-B',
      productId: 6,
      qty: 1
    });
    assert.equal(custBReserve.status, 409);

    // Customer B also cannot bypass via direct checkout without cust-A's cartId
    const custBOrder = await api(srv.baseUrl, 'POST', '/api/orders', {
      cartId: 'cust-B',
      items: [{ id: 6, qty: 1 }],
      paymentMode: 'cash'
    });
    assert.equal(custBOrder.status, 409);

    // Customer A CAN complete checkout for their own reserved unit
    const custAOrder = await api(srv.baseUrl, 'POST', '/api/orders', {
      cartId: 'cust-A',
      items: [{ id: 6, qty: 1 }],
      paymentMode: 'cash'
    });
    assert.equal(custAOrder.status, 201);
  } finally {
    await srv.close();
  }

  // Abandoned cart TTL expiry releases stock dynamically
  const db = {
    products: [{ id: 1, name: 'Rice', stock: 10, reserved: 0 }],
    cartReservations: {}
  };
  const t0 = 1000000;
  const r = inventory.setCartItem(db, 'abandoned-cart', 1, 4, t0, 5000);
  assert.equal(r.ok, true);
  assert.equal(inventory.getSellableStock(db.products[0], db, null, t0 + 1000, 5000), 6);
  // After TTL expires (t0 + 6000), expired cart reservation no longer reduces sellable stock
  assert.equal(inventory.getSellableStock(db.products[0], db, null, t0 + 6000, 5000), 10);
  assert.equal(inventory.pruneExpiredCarts(db, t0 + 6000, 5000), true);
  assert.deepEqual(db.cartReservations, {});
});

test('Issue #2/#435 UI: catalog, cart/checkout drawer, and inventory audit table update remaining stock labels dynamically', () => {
  const vm = require('node:vm');
  const elements = {};
  function makeEl(id) {
    if (!elements[id]) {
      elements[id] = {
        id,
        value: '',
        textContent: '',
        innerHTML: '',
        className: '',
        disabled: false,
        style: {},
        focus: () => {},
        getAttribute: () => ''
      };
    }
    return elements[id];
  }
  const tbodyMap = {
    '#products tbody': makeEl('products-tbody'),
    '#orders tbody': makeEl('orders-tbody'),
    '#customers-table tbody': makeEl('customers-tbody'),
    '#inventory-audit-table tbody': makeEl('inventory-tbody'),
    '#recon-table tbody': makeEl('recon-tbody')
  };

  let simStock = 10;
  let simCart = {};
  function makeProductsPayload() {
    const cartReserved = simCart[1] || 0;
    const sellable = Math.max(0, simStock - cartReserved);
    return [
      {
        id: 1,
        sku: 'GRN-001',
        name: 'Rice 5kg',
        category: 'Staples & Grains',
        unit: 'bag',
        hsn: '1006',
        gstPercent: 5,
        price: 640,
        stock: simStock,
        reserved: 0,
        cartReserved,
        sellable,
        reorderLevel: 3
      }
    ];
  }

  class MockXHR {
    open(method, url) {
      this.method = method;
      this.url = url;
    }
    setRequestHeader() {}
    send(body) {
      const payload = body ? JSON.parse(body) : null;
      if (this.url.startsWith('/api/cart/') && this.method === 'GET') {
        this.status = 200;
        this.responseText = JSON.stringify({ cartId: 'ui', items: [], products: makeProductsPayload() });
        this.onload();
        return;
      }
      if (this.url === '/api/cart/item' && this.method === 'POST') {
        if (payload.qty > simStock) {
          this.status = 409;
          this.responseText = JSON.stringify({ error: 'Rice 5kg has only ' + simStock + ' sellable available', products: makeProductsPayload() });
        } else {
          if (payload.qty === 0) delete simCart[payload.productId];
          else simCart[payload.productId] = payload.qty;
          const items = Object.keys(simCart).map((k) => ({ id: Number(k), qty: simCart[k] }));
          this.status = 200;
          this.responseText = JSON.stringify({ ok: true, qty: payload.qty, items, products: makeProductsPayload() });
        }
        this.onload();
        return;
      }
      if (this.url === '/api/cart/clear') {
        simCart = {};
        this.status = 200;
        this.responseText = JSON.stringify({ ok: true, items: [], products: makeProductsPayload() });
        this.onload();
        return;
      }
      if (this.url === '/api/pricing/preview') {
        this.status = 200;
        this.responseText = JSON.stringify({ totals: { subtotal: 640, discount: 0, tax: 32, total: 672 }, couponStatus: { valid: true } });
        this.onload();
        return;
      }
      if (this.url === '/api/orders' && this.method === 'POST') {
        simStock -= payload.items[0].qty;
        simCart = {};
        this.status = 201;
        this.responseText = JSON.stringify({ id: 9001, total: 672 });
        this.onload();
        return;
      }
      if (this.url === '/api/products') {
        this.status = 200;
        this.responseText = JSON.stringify(makeProductsPayload());
        this.onload();
        return;
      }
      if (this.url === '/api/customers') {
        this.status = 200;
        this.responseText = JSON.stringify({ customers: [], settlements: [] });
        this.onload();
        return;
      }
      this.status = 200;
      this.responseText = JSON.stringify({ summary: { inventory: {} }, rows: [] });
      this.onload();
    }
  }

  const sandbox = {
    console,
    Math,
    Number,
    String,
    Object,
    Array,
    JSON,
    Date,
    encodeURIComponent,
    parseInt,
    isNaN,
    XMLHttpRequest: MockXHR,
    document: {
      getElementById: (id) => makeEl(id),
      querySelector: (sel) => tbodyMap[sel] || makeEl(sel),
      querySelectorAll: () => []
    }
  };
  sandbox.window = sandbox;

  const appCode = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'app.js'), 'utf8');
  vm.runInNewContext(appCode, sandbox);

  // Initial: 10 items available in catalog and audit table
  assert.match(makeEl('products-tbody').innerHTML, /10 items available/);
  assert.match(makeEl('inventory-tbody').innerHTML, /10 items available/);

  // Add 2 units => 8 items remaining across catalog, cart/checkout drawer, and inventory audit table
  sandbox.onQtyInput(1, '2');
  assert.match(makeEl('products-tbody').innerHTML, /8 items remaining/);
  assert.match(makeEl('cart-items-list').innerHTML, /8 items remaining/);
  assert.match(makeEl('inventory-tbody').innerHTML, /8 items remaining/);

  // Increase to 8 units => Only 2 items left
  sandbox.onQtyInput(1, '8');
  assert.match(makeEl('products-tbody').innerHTML, /Only 2 items left/);
  assert.match(makeEl('cart-items-list').innerHTML, /Only 2 items left/);

  // Increase to 10 units => Out of stock
  sandbox.onQtyInput(1, '10');
  assert.match(makeEl('products-tbody').innerHTML, /Out of stock/);
  assert.match(makeEl('inventory-tbody').innerHTML, /Out of stock/);

  // Remove from cart => 10 items available again
  sandbox.removeFromCart(1);
  assert.match(makeEl('products-tbody').innerHTML, /10 items available/);
  assert.match(makeEl('inventory-tbody').innerHTML, /10 items available/);
});

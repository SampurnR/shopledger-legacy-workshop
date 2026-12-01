const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const vm = require('node:vm');

const config = require('../config');
const pricing = require('../lib/pricing');
const store = require('../lib/store');

const SEED_DB_PATH = path.join(__dirname, '..', 'data', 'db.json');

function createTestServer() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shopledger-409-'));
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
        tmpDir,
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

async function api(baseUrl, method, urlPath, body, extraHeaders) {
  const res = await fetch(baseUrl + urlPath, {
    method,
    headers: Object.assign({ 'Content-Type': 'application/json' }, extraHeaders || {}),
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch (e) {
    data = text;
  }
  return { status: res.status, data, headers: res.headers };
}

test('Issue #409 (1, 9, 14): idempotent concurrent checkout & settlement, payload mismatch 409, and store.transaction locking', async () => {
  const srv = await createTestServer();
  try {
    const orderPayload = {
      items: [{ id: 8, qty: 2 }],
      customerId: 3,
      paymentMode: 'khata'
    };

    // 1. Concurrent checkout with same Idempotency-Key creates only 1 order, 1 stock deduction, 1 Khata charge
    const [o1, o2] = await Promise.all([
      api(srv.baseUrl, 'POST', '/api/orders', orderPayload, { 'Idempotency-Key': 'ord-409-dup' }),
      api(srv.baseUrl, 'POST', '/api/orders', orderPayload, { 'Idempotency-Key': 'ord-409-dup' })
    ]);
    assert.equal(o1.status, 201);
    assert.equal(o2.status, 201);
    assert.equal(o1.data.id, o2.data.id);
    assert.equal(o1.headers.get('idempotency-key'), 'ord-409-dup');

    // Reusing same Idempotency-Key with a DIFFERENT payload returns 409 Conflict
    const mismatch = await api(srv.baseUrl, 'POST', '/api/orders', {
      items: [{ id: 8, qty: 3 }],
      customerId: 3,
      paymentMode: 'khata'
    }, { 'Idempotency-Key': 'ord-409-dup' });
    assert.equal(mismatch.status, 409);

    const prods = await api(srv.baseUrl, 'GET', '/api/products');
    assert.equal(prods.data.find((p) => p.id === 8).stock, 40);

    const custs = await api(srv.baseUrl, 'GET', '/api/customers');
    assert.equal(custs.data.customers.find((c) => c.id === 3).totalBilled, o1.data.total);

    // 9. Concurrent duplicate settlement with same Idempotency-Key credits only once
    const [s1, s2] = await Promise.all([
      api(srv.baseUrl, 'POST', '/api/customers/3/settle', { amount: '100', mode: 'upi' }, { 'Idempotency-Key': 'stl-409-dup' }),
      api(srv.baseUrl, 'POST', '/api/customers/3/settle', { amount: '100', mode: 'upi' }, { 'Idempotency-Key': 'stl-409-dup' })
    ]);
    assert.equal(s1.status, 201);
    assert.equal(s2.status, 201);
    assert.equal(s1.data.settlement.id, s2.data.settlement.id);

    const custsAfter = await api(srv.baseUrl, 'GET', '/api/customers');
    assert.equal(custsAfter.data.customers.find((c) => c.id === 3).totalSettled, 100);

    // 14. Exclusive lock & atomic write clean up lock/tmp files and serialize concurrent transactions
    await Promise.all([
      store.transaction((db, save) => { db.nextOrderId += 1; save(); }),
      store.transaction((db, save) => { db.nextOrderId += 1; save(); })
    ]);
    const finalDb = store.read();
    assert.equal(finalDb.nextOrderId, 1012);
    const leftovers = fs.readdirSync(srv.tmpDir).filter((f) => f.endsWith('.lock') || f.includes('.tmp.json'));
    assert.equal(leftovers.length, 0);
  } finally {
    await srv.close();
  }
});

test('Issue #409 (3, 4, 10): quantity validation in preview & checkout, initial status validation, and pending dispatch', async () => {
  const srv = await createTestServer();
  try {
    // 3. Reject 0, negative, fractional, empty, and non-numeric quantities consistently
    for (const badQty of [0, -1, 1.5, 'abc', '', null]) {
      const ord = await api(srv.baseUrl, 'POST', '/api/orders', {
        items: [{ id: 8, qty: badQty }],
        paymentMode: 'cash'
      });
      assert.equal(ord.status, 400, `Expected 400 on checkout for qty=${String(badQty)}`);

      const prev = await api(srv.baseUrl, 'POST', '/api/pricing/preview', {
        items: [{ id: 8, qty: badQty }]
      });
      assert.equal(prev.status, 400, `Expected 400 on preview for qty=${String(badQty)}`);
    }

    // 4. Reject invalid initial statuses like 'cancelled' or 'shipped'
    for (const badStatus of ['cancelled', 'shipped', 'unknown']) {
      const res = await api(srv.baseUrl, 'POST', '/api/orders', {
        items: [{ id: 8, qty: 1 }],
        status: badStatus,
        paymentMode: 'cash'
      });
      assert.equal(res.status, 400);
    }

    // Stock untouched
    let prods = await api(srv.baseUrl, 'GET', '/api/products');
    assert.equal(prods.data.find((p) => p.id === 8).stock, 42);

    // 10. Pending order dispatch transitions pending -> completed without deducting stock twice
    const pendingOrd = await api(srv.baseUrl, 'POST', '/api/orders', {
      items: [{ id: 8, qty: 2 }],
      status: 'pending',
      paymentMode: 'cash'
    });
    assert.equal(pendingOrd.status, 201);
    assert.equal(pendingOrd.data.status, 'pending');

    prods = await api(srv.baseUrl, 'GET', '/api/products');
    assert.equal(prods.data.find((p) => p.id === 8).stock, 40);

    const disp1 = await api(srv.baseUrl, 'POST', `/api/orders/${pendingOrd.data.id}/dispatch`, {});
    assert.equal(disp1.status, 200);
    assert.equal(disp1.data.status, 'completed');
    assert.ok(disp1.data.dispatchedAt);

    // Idempotent repeat dispatch succeeds without deducting stock again
    const disp2 = await api(srv.baseUrl, 'POST', `/api/orders/${pendingOrd.data.id}/dispatch`, {});
    assert.equal(disp2.status, 200);
    prods = await api(srv.baseUrl, 'GET', '/api/products');
    assert.equal(prods.data.find((p) => p.id === 8).stock, 40);

    // Cannot dispatch a cancelled order
    const cancelRes = await api(srv.baseUrl, 'POST', `/api/orders/${pendingOrd.data.id}/cancel`, {});
    assert.equal(cancelRes.status, 200);
    const dispCancelled = await api(srv.baseUrl, 'POST', `/api/orders/${pendingOrd.data.id}/dispatch`, {});
    assert.equal(dispCancelled.status, 409);
  } finally {
    await srv.close();
  }
});

test('Issue #409 (5, 6, 7, 8, 13): creditLimit=0, settlement precision, explicit zero/custom GST parity, coupon allocation, historical snapshot', async () => {
  const srv = await createTestServer();
  const origHsn1006 = config.tax.hsnSlabs['1006'];
  try {
    const db = JSON.parse(fs.readFileSync(srv.tmpDb, 'utf8'));
    db.customers[2].creditLimit = 0; // Priya Nair
    // Product 1 (HSN 1006, 5%) -> override with explicit 12%; Product 3 -> explicit 0% GST
    db.products[0].gstRate = 12;
    db.products[2].gstRate = 0;
    fs.writeFileSync(srv.tmpDb, JSON.stringify(db, null, 2));

    // 5. creditLimit=0 displays 0 and blocks Khata charge
    const custList = await api(srv.baseUrl, 'GET', '/api/customers');
    assert.equal(custList.data.customers.find((c) => c.id === 3).creditLimit, 0);

    const creditBlocked = await api(srv.baseUrl, 'POST', '/api/orders', {
      items: [{ id: 8, qty: 1 }],
      customerId: 3,
      paymentMode: 'khata'
    });
    assert.equal(creditBlocked.status, 409);

    // 6. Settlement precision: ₹0.004 rejected, ₹0.01 accepted
    const tiny = await api(srv.baseUrl, 'POST', '/api/customers/1/settle', { amount: 0.004 });
    assert.equal(tiny.status, 400);
    const exactPaisa = await api(srv.baseUrl, 'POST', '/api/customers/1/settle', { amount: 0.01 });
    assert.equal(exactPaisa.status, 201);
    assert.equal(exactPaisa.data.settlement.amount, 0.01);

    // 7. Catalog, Preview, and Checkout all use explicit 12% and explicit 0% GST
    const prods = await api(srv.baseUrl, 'GET', '/api/products');
    assert.equal(prods.data.find((p) => p.id === 1).gstPercent, 12);
    assert.equal(prods.data.find((p) => p.id === 3).gstPercent, 0);

    const preview = await api(srv.baseUrl, 'POST', '/api/pricing/preview', {
      items: [{ id: 1, qty: 1 }, { id: 3, qty: 1 }]
    });
    assert.equal(preview.status, 200);
    assert.equal(preview.data.totals.lines[0].gstPercent, 12);
    assert.equal(preview.data.totals.lines[1].gstPercent, 0);
    assert.equal(preview.data.totals.tax, 76.8);

    const checkout = await api(srv.baseUrl, 'POST', '/api/orders', {
      items: [{ id: 1, qty: 1 }, { id: 3, qty: 1 }],
      paymentMode: 'cash'
    });
    assert.equal(checkout.status, 201);
    assert.equal(checkout.data.tax, preview.data.totals.tax);
    assert.equal(checkout.data.total, preview.data.totals.total);
    assert.ok(checkout.data.pricingSnapshot);

    // 13. Historical invoice retains snapshot even after HSN config changes
    config.tax.hsnSlabs['1006'] = 18;
    const invHtml = await api(srv.baseUrl, 'GET', `/orders/${checkout.data.id}/invoice`);
    assert.equal(invHtml.status, 200);
    assert.match(invHtml.data, new RegExp(`₹${checkout.data.total.toFixed(2)}`));
    assert.doesNotMatch(invHtml.data, /Reconciliation Notice/);
  } finally {
    config.tax.hsnSlabs['1006'] = origHsn1006;
    await srv.close();
  }

  // 8. Coupon rounding: WELCOME on two ₹50.05 items => order discount 5.01, line discounts sum to 5.01
  const totals = pricing.computeTotals(
    [
      { id: 1, name: 'Item A', hsn: '1006', price: 50.05, qty: 1 },
      { id: 2, name: 'Item B', hsn: '1006', price: 50.05, qty: 1 }
    ],
    'WELCOME'
  );
  assert.equal(totals.discount, 5.01);
  const sumLines = Math.round((totals.lines[0].discount + totals.lines[1].discount) * 100) / 100;
  assert.equal(sumLines, 5.01);
});

test('Issue #409 (2, 11, 12 UI): stale cart preview, clear-cart race, network failure retry, and keyboard promo buttons', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
  assert.match(html, /<button[^>]+class="promo-chip"[^>]+data-code="WELCOME"/);
  const css = fs.readFileSync(path.join(__dirname, '..', 'public', 'css', 'style.css'), 'utf8');
  assert.match(css, /\.promo-chip:focus-visible/);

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
  const promoChipEls = ['SAVE10', 'WELCOME'].map((code) => ({
    getAttribute: (k) => (k === 'data-code' ? code : ''),
    onclick: null
  }));
  const tbodyMap = {
    '#products tbody': makeEl('products-tbody'),
    '#orders tbody': makeEl('orders-tbody'),
    '#customers-table tbody': makeEl('customers-tbody'),
    '#inventory-audit-table tbody': makeEl('inventory-tbody'),
    '#recon-table tbody': makeEl('recon-tbody')
  };

  let simCartQty = 0;
  const pendingPreview = [];
  const pendingOrders = [];
  class MockXHR {
    open(method, url) {
      this.method = method;
      this.url = url;
      this.headers = {};
    }
    setRequestHeader(k, v) {
      this.headers[k] = v;
    }
    send(body) {
      this.body = body ? JSON.parse(body) : null;
      if (this.url.startsWith('/api/products') && this.method === 'GET') {
        this.status = 200;
        this.responseText = JSON.stringify([
          { id: 1, sku: 'GRN-001', name: 'Rice', category: 'Staples', unit: 'bag', hsn: '1006', gstPercent: 5, price: 640, stock: 10, reserved: 0, sellable: 10 }
        ]);
        this.onload();
        return;
      }
      if (this.url.startsWith('/api/cart/') && this.method === 'GET') {
        this.status = 200;
        this.responseText = JSON.stringify({
          cartId: 'ui',
          items: [],
          products: [{ id: 1, sku: 'GRN-001', name: 'Rice', category: 'Staples', unit: 'bag', hsn: '1006', gstPercent: 5, price: 640, stock: 10, reserved: 0, cartReserved: 0, sellable: 10 }]
        });
        this.onload();
        return;
      }
      if (this.url === '/api/cart/item') {
        simCartQty = this.body.qty;
        this.status = 200;
        this.responseText = JSON.stringify({
          ok: true,
          qty: simCartQty,
          items: simCartQty > 0 ? [{ id: 1, qty: simCartQty }] : [],
          products: [{ id: 1, sku: 'GRN-001', name: 'Rice', category: 'Staples', unit: 'bag', hsn: '1006', gstPercent: 5, price: 640, stock: 10, reserved: 0, cartReserved: simCartQty, sellable: 10 - simCartQty }]
        });
        this.onload();
        return;
      }
      if (this.url === '/api/cart/clear') {
        simCartQty = 0;
        this.status = 200;
        this.responseText = JSON.stringify({
          ok: true,
          items: [],
          products: [{ id: 1, sku: 'GRN-001', name: 'Rice', category: 'Staples', unit: 'bag', hsn: '1006', gstPercent: 5, price: 640, stock: 10, reserved: 0, cartReserved: 0, sellable: 10 }]
        });
        this.onload();
        return;
      }
      if (this.url === '/api/pricing/preview') {
        pendingPreview.push(this);
        return;
      }
      if (this.url === '/api/orders') {
        pendingOrders.push(this);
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
    isFinite,
    XMLHttpRequest: MockXHR,
    document: {
      getElementById: (id) => makeEl(id),
      querySelector: (sel) => tbodyMap[sel] || makeEl(sel),
      querySelectorAll: (sel) => (sel === '#promo-chips .promo-chip' ? promoChipEls : [])
    }
  };
  sandbox.window = sandbox;

  const appCode = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'app.js'), 'utf8');
  vm.runInNewContext(appCode, sandbox);

  // 2. Out-of-order preview responses: qty 1 then qty 2; qty 2 arrives first, qty 1 arrives last
  sandbox.stepQty(1, 1); // pendingPreview[0]
  sandbox.stepQty(1, 1); // pendingPreview[1]
  pendingPreview[1].status = 200;
  pendingPreview[1].responseText = JSON.stringify({ totals: { subtotal: 1280, discount: 0, tax: 64, total: 1344 }, couponStatus: { valid: true } });
  pendingPreview[1].onload();
  assert.equal(makeEl('preview-total').textContent, '₹1344.00');

  pendingPreview[0].status = 200;
  pendingPreview[0].responseText = JSON.stringify({ totals: { subtotal: 640, discount: 0, tax: 32, total: 672 }, couponStatus: { valid: true } });
  pendingPreview[0].onload();
  assert.equal(makeEl('preview-total').textContent, '₹1344.00');

  // Clear cart while preview is pending -> late response must NOT restore non-zero total
  sandbox.stepQty(1, 1); // pendingPreview[2]
  makeEl('clear-cart').onclick();
  assert.equal(makeEl('preview-total').textContent, '₹0.00');
  pendingPreview[2].status = 200;
  pendingPreview[2].responseText = JSON.stringify({ totals: { subtotal: 1920, discount: 0, tax: 96, total: 2016 }, couponStatus: { valid: true } });
  pendingPreview[2].onload();
  assert.equal(makeEl('preview-total').textContent, '₹0.00');

  // 11. Network failure on checkout allows safe retry with the SAME Idempotency-Key
  sandbox.stepQty(1, 1);
  makeEl('place').onclick();
  makeEl('place').onclick(); // blocked while in flight
  assert.equal(pendingOrders.length, 1);
  assert.equal(makeEl('place').disabled, true);
  const firstKey = pendingOrders[0].headers['Idempotency-Key'];
  assert.ok(firstKey);

  pendingOrders[0].onerror();
  assert.equal(makeEl('place').disabled, false);
  assert.match(makeEl('place').textContent, /Retry/i);
  assert.match(makeEl('msg').innerHTML, /Network error/i);

  // Retry sends the exact same Idempotency-Key
  makeEl('place').onclick();
  assert.equal(pendingOrders.length, 2);
  assert.equal(pendingOrders[1].headers['Idempotency-Key'], firstKey);
});

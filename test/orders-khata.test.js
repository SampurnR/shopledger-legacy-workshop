const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const vm = require('node:vm');

const dates = require('../lib/dates');
const orders = require('../lib/orders');

const SEED_DB_PATH = path.join(__dirname, '..', 'data', 'db.json');

function createTestServer() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shopledger-iss3-'));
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
  return { status: res.status, data };
}

test('Issue #3 Part 1: order history sorts newest first and filters inclusively by date range with search/status preserved', async () => {
  const srv = await createTestServer();
  try {
    // 1. Chronological newest-first order across all 8 seed orders
    const allRes = await api(srv.baseUrl, 'GET', '/api/orders');
    assert.equal(allRes.status, 200);
    assert.deepEqual(
      allRes.data.map((o) => o.id),
      [1008, 1007, 1006, 1005, 1004, 1003, 1002, 1001]
    );

    // 2. Inclusive range including both start (05/01/2022) and end (30/01/2022) dates
    const janRes = await api(srv.baseUrl, 'GET', '/api/orders?from=2022-01-05&to=2022-01-30');
    assert.equal(janRes.status, 200);
    assert.deepEqual(
      janRes.data.map((o) => o.id),
      [1004, 1003, 1002]
    );

    // 3. Single-day inclusive range
    const singleDay = await api(srv.baseUrl, 'GET', '/api/orders?from=2022-02-02&to=2022-02-02');
    assert.deepEqual(singleDay.data.map((o) => o.id), [1005]);

    // 4. Combining date range with search & status filters
    const combined = await api(srv.baseUrl, 'GET', '/api/orders?from=2022-01-01&to=2022-03-31&status=completed&search=SAVE10');
    assert.deepEqual(combined.data.map((o) => o.id), [1004, 1002]);
  } finally {
    await srv.close();
  }
});

test('Issue #3 Part 1 unit: handles mixed string/timestamp date formats, timezone boundaries, and createdAt sorting', () => {
  assert.equal(dates.toComparableDate('28/12/2021'), '2021-12-28');
  assert.equal(dates.toComparableDate('2022-01-05'), '2022-01-05');
  assert.equal(dates.toComparableDate('2022-01-31T23:30:00.000Z'), '2022-01-31');
  assert.equal(dates.getFiscalYear('15/03/2022'), 'FY21-22');

  const epochTs = Date.UTC(2022, 0, 20, 12, 0, 0);
  const db = {
    orders: [
      { id: 1, date: '05/03/2022', createdAt: '2022-03-05T08:00:00.000Z', status: 'completed' },
      { id: 2, date: '05/03/2022', createdAt: '2022-03-05T15:30:00.000Z', status: 'completed' },
      { id: 3, date: '2022-01-31T23:45:00.000Z', status: 'completed' },
      { id: 4, date: epochTs, status: 'completed' }
    ]
  };

  // Same-day orders sort by createdAt timestamp descending (id 2 at 15:30 before id 1 at 08:00)
  assert.deepEqual(orders.list(db).map((o) => o.id), [2, 1, 3, 4]);

  // Late-UTC ISO timestamp on 2022-01-31 must remain included when filtering to=2022-01-31
  assert.deepEqual(
    orders.list(db, { from: '2022-01-01', to: '2022-01-31' }).map((o) => o.id),
    [3, 4]
  );
});

test('Issue #3 Part 2: Khata settlement example (450 + 1982.01 - 1200 - 500 = 732.01) and persistence across reload', async () => {
  const srv = await createTestServer();
  try {
    const settleRes = await api(srv.baseUrl, 'POST', '/api/customers/1/settle', {
      amount: '500',
      mode: 'upi',
      note: 'Counter payment'
    });
    assert.equal(settleRes.status, 201);
    assert.equal(typeof settleRes.data.customer.totalSettled, 'number');
    assert.equal(settleRes.data.customer.totalSettled, 1700);
    assert.equal(settleRes.data.customer.balance, 732.01);
    assert.equal(settleRes.data.settlement.amount, 500);

    // Re-query customers (simulates page reload / reopening customer account)
    const afterReload = await api(srv.baseUrl, 'GET', '/api/customers');
    assert.equal(afterReload.status, 200);
    const meera = afterReload.data.customers.find((c) => c.id === 1);
    assert.equal(meera.openingBalance, 450);
    assert.equal(meera.totalBilled, 1982.01);
    assert.equal(meera.totalSettled, 1700);
    assert.equal(meera.balance, 732.01);

    // Settlement history preserves previous settlements plus the newly recorded one
    const meeraSettlements = afterReload.data.settlements.filter((s) => s.customerId === 1);
    assert.equal(meeraSettlements.length, 3);
    assert.equal(meeraSettlements[0].amount, 500);
  } finally {
    await srv.close();
  }
});

test('Issue #3 Part 2: decimal precision, validation (zero/negative/invalid/excessive), and duplicate settlement prevention', async () => {
  const srv = await createTestServer();
  try {
    // Reject zero, negative, non-numeric, sub-paisa, and excessive amounts
    for (const badAmount of [0, '0', -100, '-25.5', '', 'abc', null, 0.004, 1500, 1232.02]) {
      const badRes = await api(srv.baseUrl, 'POST', '/api/customers/1/settle', {
        amount: badAmount,
        mode: 'cash'
      });
      assert.equal(badRes.status, 400, `Expected 400 for amount=${String(badAmount)}`);
    }

    // Balance for Meera Joshi must remain untouched at 1232.01
    let custs = await api(srv.baseUrl, 'GET', '/api/customers');
    assert.equal(custs.data.customers.find((c) => c.id === 1).balance, 1232.01);

    // Concurrent duplicate settlement with same idempotencyKey must reduce balance only once
    const payload = {
      amount: '100.10',
      mode: 'upi',
      note: 'Decimal test',
      idempotencyKey: 'khata-dup-100'
    };
    const [r1, r2] = await Promise.all([
      api(srv.baseUrl, 'POST', '/api/customers/1/settle', payload),
      api(srv.baseUrl, 'POST', '/api/customers/1/settle', payload)
    ]);
    assert.ok([200, 201].includes(r1.status));
    assert.ok([200, 201].includes(r2.status));
    assert.equal(r1.data.settlement.id, r2.data.settlement.id);

    // Follow up with 0.20 (tests 0.10 + 0.20 exact paise arithmetic without float drift)
    const r3 = await api(srv.baseUrl, 'POST', '/api/customers/1/settle', {
      amount: '0.20',
      mode: 'cash',
      idempotencyKey: 'khata-dec-020'
    });
    assert.equal(r3.status, 201);
    assert.equal(r3.data.customer.totalSettled, 1300.3);
    assert.equal(r3.data.customer.balance, 1131.71); // 1232.01 - 100.30

    // Exact full remaining balance succeeds (1131.71 -> 0)
    const fullPay = await api(srv.baseUrl, 'POST', '/api/customers/1/settle', {
      amount: '1131.71',
      mode: 'neft'
    });
    assert.equal(fullPay.status, 201);
    assert.equal(fullPay.data.customer.balance, 0);

    // Settling again when balance is 0 must be rejected as excessive
    const afterPaid = await api(srv.baseUrl, 'POST', '/api/customers/1/settle', {
      amount: '1',
      mode: 'cash'
    });
    assert.equal(afterPaid.status, 400);
  } finally {
    await srv.close();
  }
});

test('Issue #3 UI: Khata table formats totalSettled as currency and settlement button blocks duplicate submissions', () => {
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

  const settleXhrs = [];
  class MockXHR {
    open(method, url) {
      this.method = method;
      this.url = url;
    }
    setRequestHeader() {}
    send(body) {
      this.body = body ? JSON.parse(body) : null;
      if (this.url === '/api/customers') {
        this.status = 200;
        this.responseText = JSON.stringify({
          customers: [
            {
              id: 1,
              name: 'Meera Joshi',
              phone: '98230 11420',
              type: 'Retail',
              creditLimit: 5000,
              openingBalance: 450,
              totalBilled: 1982.01,
              totalSettled: 1200,
              balance: 1232.01
            }
          ],
          settlements: []
        });
        this.onload();
        return;
      }
      if (this.url === '/api/customers/1/settle') {
        settleXhrs.push(this);
        return;
      }
      if (this.url.startsWith('/api/cart/')) {
        this.status = 200;
        this.responseText = JSON.stringify({ cartId: 'ui', items: [], products: [] });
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
      querySelectorAll: () => []
    }
  };
  sandbox.window = sandbox;

  const appCode = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'app.js'), 'utf8');
  vm.runInNewContext(appCode, sandbox);

  // Total Settled must be formatted as currency (₹1200.00), not raw string "1200"
  assert.match(makeEl('customers-tbody').innerHTML, /₹1200\.00/);

  // Double-clicking settlement button sends only 1 XHR and disables button while pending
  makeEl('settle-customer').value = '1';
  makeEl('settle-amount').value = '500';
  makeEl('btn-record-settlement').onclick();
  makeEl('btn-record-settlement').onclick();
  assert.equal(settleXhrs.length, 1);
  assert.equal(makeEl('btn-record-settlement').disabled, true);
  assert.ok(settleXhrs[0].body.idempotencyKey);

  // Completing XHR re-enables button and shows updated balance
  settleXhrs[0].status = 201;
  settleXhrs[0].responseText = JSON.stringify({
    ok: true,
    settlement: { id: 505, amount: 500 },
    customer: { id: 1, name: 'Meera Joshi', totalSettled: 1700, balance: 732.01 }
  });
  settleXhrs[0].onload();
  assert.equal(makeEl('btn-record-settlement').disabled, false);
  assert.match(makeEl('khata-msg').textContent, /₹732\.01/);
});

test('Issue #3 Problem B: all 10 Khata settlement scenarios (1000->300->700, 1000->1000->0, excessive, 0, negative, decimal, idempotency, refresh, new order)', async () => {
  const srv = await createTestServer();
  try {
    // Seed customer with exact ₹1,000 balance
    const db = JSON.parse(fs.readFileSync(srv.tmpDb, 'utf8'));
    db.customers.push({
      id: 99,
      name: 'Test Khata Customer',
      phone: '99999 00000',
      type: 'Retail',
      gstin: '',
      creditLimit: 5000,
      openingBalance: 1000,
      totalBilled: 0,
      totalSettled: 0,
      balance: 1000
    });
    fs.writeFileSync(srv.tmpDb, JSON.stringify(db, null, 2));

    // Scenario 4 & 5: Settlement ₹0 and negative settlement rejected
    assert.equal((await api(srv.baseUrl, 'POST', '/api/customers/99/settle', { amount: 0 })).status, 400);
    assert.equal((await api(srv.baseUrl, 'POST', '/api/customers/99/settle', { amount: -100 })).status, 400);

    // Scenario 3: Balance ₹1,000; settlement ₹1,200 rejected (no advance payments)
    const overPay = await api(srv.baseUrl, 'POST', '/api/customers/99/settle', { amount: 1200 });
    assert.equal(overPay.status, 400);
    assert.match(overPay.data.error, /exceeds outstanding Khata balance/i);

    // Scenario 1: Balance ₹1,000; settlement ₹300 -> balance ₹700
    const s1 = await api(srv.baseUrl, 'POST', '/api/customers/99/settle', { amount: '300', mode: 'cash' });
    assert.equal(s1.status, 201);
    assert.equal(s1.data.customer.balance, 700);

    // Scenario 8: Decimal settlement ₹100.25 -> balance ₹599.75
    const s2 = await api(srv.baseUrl, 'POST', '/api/customers/99/settle', { amount: '100.25', mode: 'upi' });
    assert.equal(s2.status, 201);
    assert.equal(s2.data.customer.balance, 599.75);

    // Scenario 7: Repeated API request via Idempotency-Key header processes only once
    const rep1 = await api(srv.baseUrl, 'POST', '/api/customers/99/settle', { amount: '99.75', mode: 'upi' }, { 'Idempotency-Key': 'hdr-stl-1' });
    const rep2 = await api(srv.baseUrl, 'POST', '/api/customers/99/settle', { amount: '99.75', mode: 'upi' }, { 'Idempotency-Key': 'hdr-stl-1' });
    assert.equal(rep1.status, 201);
    assert.ok([200, 201].includes(rep2.status));
    assert.equal(rep2.data.settlement.id, rep1.data.settlement.id);
    assert.equal(rep2.data.customer.balance, 500);

    // Scenario 2: Remaining balance ₹500 (or ₹1,000 full payoff); full settlement ₹500 -> balance ₹0
    const full = await api(srv.baseUrl, 'POST', '/api/customers/99/settle', { amount: '500', mode: 'neft' });
    assert.equal(full.status, 201);
    assert.equal(full.data.customer.balance, 0);

    // Scenario 9: Refresh customer account & verify persisted JSON state agrees
    const refreshed = await api(srv.baseUrl, 'GET', '/api/customers');
    const c99 = refreshed.data.customers.find((c) => c.id === 99);
    assert.equal(c99.balance, 0);
    assert.equal(c99.totalSettled, 1000);
    const persisted = JSON.parse(fs.readFileSync(srv.tmpDb, 'utf8'));
    assert.equal(persisted.customers.find((c) => c.id === 99).balance, 0);

    // Scenario 10: Add a new Khata order after settlement -> balance increases accurately
    const newOrder = await api(srv.baseUrl, 'POST', '/api/orders', {
      items: [{ id: 8, qty: 2 }], // 2 * 140 = 280 + 18% GST = 330.40
      customerId: 99,
      paymentMode: 'khata'
    });
    assert.equal(newOrder.status, 201);

    const afterOrder = await api(srv.baseUrl, 'GET', '/api/customers');
    const c99After = afterOrder.data.customers.find((c) => c.id === 99);
    assert.equal(c99After.balance, newOrder.data.total);
    assert.equal(c99After.totalBilled, newOrder.data.total);

    // Full ₹1,000 -> ₹1,000 -> ₹0 single-shot verification on another account
    const db2 = JSON.parse(fs.readFileSync(srv.tmpDb, 'utf8'));
    db2.customers.push({
      id: 100,
      name: 'Full Pay Customer',
      phone: '99999 11111',
      type: 'Retail',
      creditLimit: 5000,
      openingBalance: 1000,
      totalBilled: 0,
      totalSettled: 0,
      balance: 1000
    });
    fs.writeFileSync(srv.tmpDb, JSON.stringify(db2, null, 2));
    const exactFull = await api(srv.baseUrl, 'POST', '/api/customers/100/settle', { amount: 1000 });
    assert.equal(exactFull.status, 201);
    assert.equal(exactFull.data.customer.balance, 0);
  } finally {
    await srv.close();
  }
});

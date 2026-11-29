const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shopledger-test-'));
const dbFile = path.join(tempDir, 'fixture.json');
process.env.SHOPLEDGER_DB_FILE = dbFile;
fs.writeFileSync(dbFile, JSON.stringify({
  nextOrderId: 1,
  nextSettlementId: 1,
  products: [{ id: 1, sku: 'RICE', name: 'Rice', hsn: '1006', price: 100, stock: 1, reserved: 0 }],
  customers: [{ id: 10, name: 'Test Customer', openingBalance: 0, totalBilled: 0, totalSettled: 0, creditLimit: 1000 }],
  orders: [], settlements: [], auditLog: []
}));
const app = require('../server');
let server;
let base;

test.before(async function () {
  server = app.listen(0);
  await new Promise(resolve => server.once('listening', resolve));
  base = 'http://127.0.0.1:' + server.address().port;
});

test.after(async function () {
  await new Promise(resolve => server.close(resolve));
  fs.rmSync(tempDir, { recursive: true, force: true });
});

async function request(route, method, body) {
  const response = await fetch(base + route, {
    method: method || 'GET',
    headers: body ? { 'content-type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined
  });
  return { status: response.status, body: await response.json() };
}

test('API workflow sells final unit, rejects excess and invalid quantities, cancels once, and reports consistent totals', async function () {
  let result = await request('/api/orders', 'POST', { items: [{ id: 1, qty: 1 }], coupon: 'WELCOME' });
  assert.equal(result.status, 201);
  assert.equal(result.body.subtotal, 100);
  assert.equal(result.body.discount, 5);
  assert.equal(result.body.tax, 4.75);
  assert.equal(result.body.total, 99.75);

  assert.equal((await request('/api/orders', 'POST', { items: [{ id: 1, qty: 1 }] })).status, 409);
  assert.equal((await request('/api/orders', 'POST', { items: [{ id: 1, qty: 0.5 }] })).status, 400);
  assert.equal((await request('/api/orders', 'POST', { items: [{ id: 1, qty: '2x' }] })).status, 400);
  assert.equal((await request('/api/orders', 'POST', { items: [{ id: 1, qty: 1 }, { id: 1, qty: 1 }] })).status, 409);

  result = await request('/api/orders/1/cancel', 'POST', {});
  assert.equal(result.status, 200);
  assert.equal((await request('/api/orders/1/cancel', 'POST', {})).status, 400);
  const products = await request('/api/products');
  assert.equal(products.body[0].stock, 1);
  assert.equal(products.body[0].reserved, 0);
  const invoiceResponse = await fetch(base + '/orders/1/invoice');
  const invoiceHtml = await invoiceResponse.text();
  assert.equal(invoiceResponse.status, 200);
  assert.match(invoiceHtml, /₹99\.75/);

  result = await request('/api/orders', 'POST', { items: [{ id: 1, qty: 1 }] });
  assert.equal(result.status, 201);
  const reports = await request('/api/reports/dashboard');
  assert.equal(reports.body.summary.grossRevenue, 105);
  assert.equal(reports.body.summary.cancelledCount, 1);
  const reconciliation = await request('/api/reports/gst-reconciliation');
  assert.equal(reconciliation.body.totalChecked, 1);
  assert.equal(reconciliation.body.mismatchCount, 0);
  await request('/api/orders/2/cancel', 'POST', {});
});

test('pricing preview rejects invalid lines and settlement endpoint records amounts safely', async function () {
  assert.equal((await request('/api/pricing/preview', 'POST', { items: [{ id: 1, qty: 'nope' }] })).status, 400);
  assert.equal((await request('/api/orders?from=2026-02-30')).status, 400);
  let result = await request('/api/orders', 'POST', { items: [{ id: 1, qty: 1 }], paymentMode: 'khata', customerId: 10 });
  assert.equal(result.status, 201);
  result = await request('/api/customers/10/settle', 'POST', { amount: '25.50', mode: 'upi' });
  assert.equal(result.status, 201);
  assert.equal(result.body.customer.totalSettled, 25.5);
  assert.equal(result.body.customer.balance, 79.5);
  assert.equal((await request('/api/customers/10/settle', 'POST', { amount: '1000' })).status, 400);
  const cancelled = await request('/api/orders/3/cancel', 'POST', {});
  assert.equal(cancelled.status, 200);
  const customerList = await request('/api/customers');
  assert.equal(customerList.body.customers[0].balance, -25.5);
});

test('order customer references and note fields reject malformed values consistently', async function () {
  fs.writeFileSync(dbFile, JSON.stringify({
    nextOrderId: 1,
    nextSettlementId: 1,
    products: [{ id: 1, sku: 'RICE', name: 'Rice', hsn: '1006', price: 100, stock: 2, reserved: 0 }],
    customers: [{ id: 10, name: 'Test Customer', openingBalance: 10, totalBilled: 0, totalSettled: 0, creditLimit: 1000 }],
    orders: [], settlements: [], auditLog: []
  }));
  for (const paymentMode of ['cash', 'upi']) {
    assert.equal((await request('/api/orders', 'POST', { items: [{ id: 1, qty: 1 }], paymentMode, customerId: 'bad" onerror="x' })).status, 400);
    assert.equal((await request('/api/orders', 'POST', { items: [{ id: 1, qty: 1 }], paymentMode, customerId: 999 })).status, 400);
  }
  assert.equal((await request('/api/orders', 'POST', { items: [{ id: 1, qty: 1 }], customerId: 10 })).status, 201);
  assert.equal((await request('/api/orders/1/cancel', 'POST', { reason: 42 })).status, 400);
  assert.equal((await request('/api/orders/1/cancel', 'POST', { reason: 'x'.repeat(501) })).status, 400);
  assert.equal((await request('/api/orders/1/cancel', 'POST', { reason: '<img src=x>' })).status, 200);

  assert.equal((await request('/api/customers/10/settle', 'POST', { amount: 1, note: 42 })).status, 400);
  assert.equal((await request('/api/customers/10/settle', 'POST', { amount: 1, note: 'x'.repeat(501) })).status, 400);
  assert.equal((await request('/api/customers/10/settle', 'POST', { amount: 1, note: '<img src=x>' })).status, 201);
});

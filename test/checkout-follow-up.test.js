var assert = require('node:assert/strict');
var test = require('node:test');
var fs = require('node:fs');
var os = require('node:os');
var path = require('node:path');
var spawnSync = require('node:child_process').spawnSync;
var sample = require('../data/db.json');
var pricing = require('../lib/pricing');

test('coupon allocation distributes the final paisa deterministically', function () {
  var totals = pricing.computeTotals([{ price: 50.05, qty: 1 }, { price: 50.05, qty: 1 }], 'WELCOME');
  assert.equal(totals.discount, 5.01);
  assert.deepEqual(totals.lines.map(function (line) { return line.discount; }), [2.51, 2.50]);
});

test('HTTP checkout, settlement, dispatch and JSON persistence', async function (t) {
  var dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shopledger-test-'));
  var file = path.join(dir, 'db.json');
  t.after(function () { fs.rmSync(dir, { recursive: true, force: true }); });
  var start = structuredClone(sample);
  var product = start.products.find(function (item) { return item.hsn === '1006' && item.stock - item.reserved > 1; });
  product.gstRate = 12;
  start.customers[1].creditLimit = 0;
  delete start.customers[2].creditLimit;
  fs.writeFileSync(file, JSON.stringify(start));
  process.env.SHOPLEDGER_DB_FILE = file;
  var app = require('../server');
  var store = require('../lib/store');
  delete process.env.SHOPLEDGER_DB_FILE;
  var config = require('../config');

  async function listen() {
    var instance = app.listen(0, '127.0.0.1');
    await require('node:events').once(instance, 'listening');
    return instance;
  }
  var server = await listen();
  t.after(function () { server.close(); });
  function request(route, body, key) {
    var url = 'http://127.0.0.1:' + server.address().port + route;
    if (body === undefined) return fetch(url);
    var headers = { 'Content-Type': 'application/json' };
    if (key) headers['Idempotency-Key'] = key;
    return fetch(url, { method: 'POST', headers: headers, body: JSON.stringify(body) });
  }

  var payload = { items: [{ id: product.id, qty: '1' }], status: 'pending', paymentMode: 'khata', customerId: 1, coupon: 'SAVE10' };
  for (var qty of [0, -1, 1.5, '2junk', undefined, Number.MAX_SAFE_INTEGER + 1]) {
    var invalid = { items: [{ id: product.id, qty: qty }] };
    assert.equal((await request('/api/pricing/preview', invalid)).status, 400);
    assert.equal((await request('/api/orders', invalid)).status, 400);
  }
  assert.equal((await request('/api/orders', { ...payload, status: 'cancelled' })).status, 400);
  assert.equal((await request('/api/orders', { ...payload, customerId: start.customers[1].id })).status, 409);
  assert.equal((await request('/api/customers/1/settle', { amount: '0.004' })).status, 400);
  assert.deepEqual(store.read(), start);
  var customers = (await (await request('/api/customers')).json()).customers;
  assert.equal(customers[1].creditLimit, 0);
  assert.equal(customers[2].creditLimit, 5000);

  var catalog = await (await request('/api/products')).json();
  assert.equal(catalog.find(function (item) { return item.id === product.id; }).gstPercent, 12);
  var preview = await (await request('/api/pricing/preview', payload)).json();
  assert.equal(preview.totals.lines[0].gstPercent, 12);

  var responses = await Promise.all([request('/api/orders', payload, 'order-1'), request('/api/orders', payload, 'order-1')]);
  assert.deepEqual(responses.map(function (response) { return response.status; }), [201, 201]);
  var order = await responses[0].json();
  assert.deepEqual(await responses[1].json(), order);
  assert.deepEqual(order.pricing, preview.totals);
  var afterOrder = store.read();
  assert.equal(afterOrder.orders.length, start.orders.length + 1);
  assert.equal(afterOrder.products.find(function (item) { return item.id === product.id; }).stock, product.stock - 1);
  assert.equal(afterOrder.customers[0].totalBilled, pricing.round2(start.customers[0].totalBilled + order.total));
  assert.equal((await request('/api/orders', { ...payload, status: 'completed' }, 'order-1')).status, 409);

  var settlements = await Promise.all([
    request('/api/customers/1/settle', { amount: '500' }, 'settle-1'),
    request('/api/customers/1/settle', { amount: '500' }, 'settle-1')
  ]);
  assert.deepEqual(settlements.map(function (response) { return response.status; }), [201, 201]);
  assert.deepEqual(await settlements[0].json(), await settlements[1].json());
  assert.equal(store.read().settlements.length, start.settlements.length + 1);
  assert.equal(store.read().customers[0].totalSettled, 1700);

  var invoicePath = '/orders/' + order.id + '/invoice';
  var original = await (await request(invoicePath)).text();
  config.tax.hsnSlabs['1006'] = 18;
  config.coupons.SAVE10.active = false;
  assert.equal(await (await request(invoicePath)).text(), original);
  var dispatchPath = '/api/orders/' + order.id + '/dispatch';
  var dispatched = await (await request(dispatchPath, {})).json();
  assert.equal(dispatched.status, 'completed');
  assert.ok(dispatched.dispatchedAt);
  var afterDispatch = store.read();
  assert.deepEqual(await (await request(dispatchPath, {})).json(), dispatched);
  assert.deepEqual(store.read(), afterDispatch);
  assert.deepEqual(afterDispatch.products, afterOrder.products);
  assert.equal(afterDispatch.customers[0].totalBilled, afterOrder.customers[0].totalBilled);

  await new Promise(function (resolve) { server.close(resolve); });
  server = await listen();
  assert.deepEqual(await (await request('/api/orders', payload, 'order-1')).json(), order);
  assert.deepEqual(store.read(), afterDispatch);

  t.mock.method(fs, 'renameSync', function () { throw new Error('replacement failed'); });
  assert.throws(function () { store.write(start); }, /replacement failed/);
  assert.deepEqual(store.read(), afterDispatch);
  assert.deepEqual(fs.readdirSync(dir), ['db.json']);
  t.mock.restoreAll();

  var restarted = spawnSync(process.execPath, ['-e', `
    const assert = require('node:assert/strict');
    require('./lib/store').lock();
    const second = require('node:child_process').spawnSync(process.execPath, ['server.js'], { encoding: 'utf8', timeout: 3000 });
    assert.notEqual(second.status, 0);
    assert.match(second.stderr, /Database is already locked/);
    const app = require('./server').listen(0, '127.0.0.1', async () => {
      try {
        const response = await fetch('http://127.0.0.1:' + app.address().port + '/api/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Idempotency-Key': 'order-1' },
          body: process.argv[1]
        });
        assert.equal(response.status, 201);
        console.log(JSON.stringify(await response.json()));
      } catch (error) {
        console.error(error);
        process.exitCode = 1;
      } finally {
        app.close();
      }
    });
  `, JSON.stringify(payload)], {
    env: { ...process.env, SHOPLEDGER_DB_FILE: file, PORT: '0' }, encoding: 'utf8', timeout: 8000
  });
  assert.equal(restarted.status, 0, restarted.stderr);
  assert.deepEqual(JSON.parse(restarted.stdout), order);
  assert.equal(fs.existsSync(file + '.lock'), false);
  assert.deepEqual(store.read(), afterDispatch);
});

'use strict';

var assert = require('node:assert/strict');
var test = require('node:test');
var app = require('../server');
var store = require('../lib/store');

function makeDb(products) {
  return {
    products: products,
    orders: [],
    customers: [],
    settlements: [],
    auditLog: [],
    nextOrderId: 1001,
    nextSettlementId: 501
  };
}

async function withInMemoryStore(db, run) {
  var originalRead = store.read;
  var originalWrite = store.write;
  var writeCount = 0;
  var server;

  store.read = function () {
    return db;
  };
  store.write = function (writtenDb) {
    assert.strictEqual(writtenDb, db);
    writeCount++;
  };

  try {
    server = app.listen(0, '127.0.0.1');
    await new Promise(function (resolve, reject) {
      server.once('listening', resolve);
      server.once('error', reject);
    });

    var baseUrl = 'http://127.0.0.1:' + server.address().port;
    await run(baseUrl, db, function () { return writeCount; });
  } finally {
    if (server) {
      await new Promise(function (resolve) {
        server.close(resolve);
      });
    }
    store.read = originalRead;
    store.write = originalWrite;
  }
}

async function postOrder(baseUrl, body) {
  var response = await fetch(baseUrl + '/api/orders', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      connection: 'close'
    },
    body: JSON.stringify(body)
  });

  assert.equal(response.status, 201);
  return response.json();
}

test('Invoice matches the checkout HSN slab and billed total', async function () {
  var db = makeDb([{
    id: 1,
    sku: 'RICE-1006',
    name: 'Rice',
    hsn: '1006',
    price: 100,
    stock: 10
  }]);

  await withInMemoryStore(db, async function (baseUrl, memoryDb, getWriteCount) {
    var order = await postOrder(baseUrl, {
      items: [{ id: 1, qty: 2 }]
    });

    assert.equal(order.subtotal, 200);
    assert.equal(order.discount, 0);
    assert.equal(order.tax, 10);
    assert.equal(order.total, 210);
    assert.equal(order.items[0].hsn, '1006');
    assert.equal(Object.hasOwn(order.items[0], 'gstRate'), false);
    assert.equal(memoryDb.orders.length, 1);
    assert.equal(getWriteCount(), 1);

    var invoiceResponse = await fetch(baseUrl + '/orders/' + order.id + '/invoice', {
      headers: { connection: 'close' }
    });
    assert.equal(invoiceResponse.status, 200);
    var html = await invoiceResponse.text();

    assert.match(html, /<td class="r">5%<\/td>/);
    assert.match(html, /<td class="r">₹10\.00<\/td>/);
    assert.match(html, /Invoice Total<\/td><td class="r">₹210\.00/);
    assert.doesNotMatch(html, /Accountant Reconciliation Notice/);

    var reconciliationResponse = await fetch(baseUrl + '/api/reports/gst-reconciliation', {
      headers: { connection: 'close' }
    });
    var reconciliation = await reconciliationResponse.json();
    assert.equal(reconciliation.mismatchCount, 0);
    assert.equal(reconciliation.rows[0].ledgerTax, 10);
    assert.equal(reconciliation.rows[0].invoiceTax, 10);
    assert.equal(reconciliation.rows[0].ledgerTotal, 210);
    assert.equal(reconciliation.rows[0].invoiceTotal, 210);
    assert.equal(reconciliation.rows[0].delta, 0);
    assert.equal(reconciliation.rows[0].matched, true);
  });
});

test('Invoice uses the checkout coupon cap and post-discount GST', async function () {
  var db = makeDb([{
    id: 2,
    sku: 'BULK-UNKNOWN-HSN',
    name: 'Bulk goods',
    hsn: '9999',
    price: 1600,
    stock: 10
  }]);

  await withInMemoryStore(db, async function (baseUrl, memoryDb) {
    var order = await postOrder(baseUrl, {
      items: [{ id: 2, qty: 1 }],
      coupon: 'SAVE10'
    });

    assert.equal(order.subtotal, 1600);
    assert.equal(order.discount, 150);
    assert.equal(order.tax, 261);
    assert.equal(order.total, 1711);
    assert.equal(memoryDb.orders[0].total, 1711);

    var invoice = require('../lib/invoice').computeInvoiceFigures(order);
    assert.equal(invoice.subtotal, 1600);
    assert.equal(invoice.discount, 150);
    assert.equal(invoice.tax, 261);
    assert.equal(invoice.cgst, 130.5);
    assert.equal(invoice.sgst, 130.5);
    assert.equal(invoice.total, 1711);

    var invoiceResponse = await fetch(baseUrl + '/orders/' + order.id + '/invoice', {
      headers: { connection: 'close' }
    });
    var html = await invoiceResponse.text();
    assert.match(html, /GST Amt<\/th>/);
    assert.match(html, /₹150\.00/);
    assert.match(html, /₹261\.00/);
    assert.match(html, /Invoice Total<\/td><td class="r">₹1711\.00/);
    assert.doesNotMatch(html, /Accountant Reconciliation Notice/);
  });
});

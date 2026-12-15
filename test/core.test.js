const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const dates = require('../lib/dates');
const inventory = require('../lib/inventory');
const orders = require('../lib/orders');
const ledger = require('../lib/ledger');
const invoice = require('../lib/invoice');
const pricing = require('../lib/pricing');

test('date keys sort chronologically and fiscal year handles both accepted formats', () => {
  assert.equal(dates.normalizeDateKey('31/01/2025'), '2025-01-31');
  assert.equal(dates.normalizeDateKey('2025-01-31'), '2025-01-31');
  assert.equal(dates.getFiscalYear('31/03/2025'), 'FY24-25');
  assert.equal(dates.getFiscalYear('2025-04-01'), 'FY25-26');
});

test('order date filtering and sorting work across months and years', () => {
  const db = { orders: [
    { id: 1, date: '31/12/2024' },
    { id: 2, date: '01/01/2025' },
    { id: 3, date: '01/01/2025' }
  ] };
  const filtered = orders.list(db, { from: '2025-01-01', to: '2025-01-01' });
  assert.deepEqual(filtered.map(o => o.id), [3, 2]);
});

test('inventory check allows exact available quantity and cancellation restores stock once', () => {
  const products = [{ id: 8, stock: 3, reserved: 1, name: 'Item' }];
  assert.equal(inventory.check(products, [{ id: 8, qty: 2 }]).ok, true);
  inventory.reserve(products, [{ id: 8, qty: 2 }]);
  assert.equal(products[0].stock, 1);
  const db = { products, orders: [{ id: 1, status: 'completed', items: [{ id: 8, qty: 2 }] }] };
  assert.equal(orders.cancel(db, 1, 'test').ok, true);
  assert.equal(products[0].stock, 3);
  assert.equal(orders.cancel(db, 1, 'again').ok, false);
  assert.equal(products[0].stock, 3);
});

test('settlement input rejects invalid numbers and numeric strings are accounted accurately', () => {
  const db = { customers: [{ id: 1, name: 'A', totalSettled: 0, totalBilled: 40 }], settlements: [], nextSettlementId: 1 };
  assert.equal(ledger.recordSettlement(db, 1, 'NaN').ok, false);
  assert.equal(ledger.recordSettlement(db, 1, -1).ok, false);
  assert.equal(ledger.recordSettlement(db, 1, '12.50').ok, true);
  assert.equal(db.customers[0].totalSettled, 12.5);
});

test('invoice uses the order pricing snapshot and preserves recorded totals', () => {
  const items = [{ id: 2, name: 'Pulses', hsn: '0713', price: 100, qty: 2 }];
  const snapshot = pricing.computeTotals(items, '');
  const order = { items, coupon: '', subtotal: snapshot.subtotal, discount: snapshot.discount,
    tax: snapshot.tax, total: snapshot.total, pricingSnapshot: snapshot };
  const invoiceFigures = invoice.computeInvoiceFigures(order);
  assert.equal(invoiceFigures.total, snapshot.total);
  assert.equal(invoiceFigures.tax, snapshot.tax);
  order.pricingSnapshot = null;
  const legacy = invoice.computeInvoiceFigures(order);
  assert.equal(legacy.total, order.total);
});

test('JSON store replaces data atomically and leaves parseable content', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shopledger-store-'));
  const dbPath = path.join(dir, 'db.json');
  const previous = process.env.SHOPLEDGER_DB_FILE;
  process.env.SHOPLEDGER_DB_FILE = dbPath;
  delete require.cache[require.resolve('../lib/store')];
  const store = require('../lib/store');
  try {
    store.write({ products: [{ id: 1 }], orders: [] });
    assert.deepEqual(store.read().products, [{ id: 1 }]);
    assert.deepEqual(fs.readdirSync(dir), ['db.json']);
  } finally {
    if (previous === undefined) delete process.env.SHOPLEDGER_DB_FILE;
    else process.env.SHOPLEDGER_DB_FILE = previous;
    fs.rmSync(dir, { recursive: true, force: true });
    delete require.cache[require.resolve('../lib/store')];
  }
});

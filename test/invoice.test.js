const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

const config = require('../config');
const pricing = require('../lib/pricing');
const invoice = require('../lib/invoice');
const reports = require('../lib/reports');

const SEED_DB_PATH = path.join(__dirname, '..', 'data', 'db.json');

function createTestServer() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shopledger-inv1-'));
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

test('Issue #1: all existing orders reconcile with zero GST or total mismatches', () => {
  const db = JSON.parse(fs.readFileSync(SEED_DB_PATH, 'utf8'));
  const recon = reports.getGstReconciliation(db);

  assert.equal(recon.totalChecked, 8);
  assert.equal(recon.mismatchCount, 0);
  assert.equal(recon.totalDelta, 0);

  // Spot check Order #1002 and #1004 from Issue #1 description
  const ord1002 = recon.rows.find((r) => r.orderId === 1002);
  assert.equal(ord1002.invoiceTax, 45.9);
  assert.equal(ord1002.invoiceTotal, 963.9);
  assert.equal(ord1002.matched, true);

  const ord1004 = recon.rows.find((r) => r.orderId === 1004);
  assert.equal(ord1004.invoiceDiscount, 150);
  assert.equal(ord1004.invoiceTax, 104.5);
  assert.equal(ord1004.invoiceTotal, 2194.5);
  assert.equal(ord1004.matched, true);
});

test('Issue #1 example: ₹1,000 item at 18% GST yields ₹180 GST (CGST ₹90 + SGST ₹90) and ₹1,180 total everywhere', () => {
  const items = [{ id: 1, name: 'Test 18% Product', hsn: '0902', gstRate: 18, price: 1000, qty: 1 }];
  const billed = pricing.computeTotals(items, '');
  const inv = invoice.computeInvoiceFigures({ id: 901, items, coupon: '' });
  const html = invoice.render({
    id: 901,
    date: '02/12/2026',
    customer: 'Walk-in',
    paymentMode: 'cash',
    status: 'completed',
    items,
    coupon: '',
    subtotal: billed.subtotal,
    discount: billed.discount,
    tax: billed.tax,
    total: billed.total
  });

  assert.equal(billed.subtotal, 1000);
  assert.equal(billed.tax, 180);
  assert.equal(billed.cgst, 90);
  assert.equal(billed.sgst, 90);
  assert.equal(billed.total, 1180);

  assert.equal(inv.subtotal, 1000);
  assert.equal(inv.taxable, 1000);
  assert.equal(inv.tax, 180);
  assert.equal(inv.cgst, 90);
  assert.equal(inv.sgst, 90);
  assert.equal(inv.total, 1180);

  assert.match(html, /₹1180\.00/);
  assert.match(html, /₹90\.00/);
  assert.match(html, /₹180\.00/);
  assert.doesNotMatch(html, /Reconciliation Notice/);
});

test('Issue #1: single, same-rate, mixed-rate, pre-GST discount, decimal prices, and odd-paisa CGST/SGST split match checkout', () => {
  // 1. Multiple products with same GST rate (5%) + lowercase coupon normalization + maxDiscount cap
  const sameRateItems = [
    { id: 1, name: 'Rice', hsn: '1006', price: 640, qty: 2 },
    { id: 2, name: 'Dal', hsn: '0713', price: 165, qty: 2 }
  ];
  const billedSame = pricing.computeTotals(sameRateItems, 'save10');
  const invSame = invoice.computeInvoiceFigures({ items: sameRateItems, coupon: 'save10' });
  assert.equal(invSame.discount, billedSame.discount);
  assert.equal(invSame.taxable, billedSame.taxable);
  assert.equal(invSame.tax, billedSame.tax);
  assert.equal(invSame.total, billedSame.total);

  // 2. Mixed GST rates (5%, 12%, 18%) with FLAT50 applied before GST
  const mixedItems = [
    { id: 2, name: 'Dal 5%', hsn: '0713', price: 165, qty: 1 },
    { id: 6, name: 'Ghee 12%', hsn: '0405', price: 450, qty: 1 },
    { id: 8, name: 'Chai 18%', hsn: '0902', price: 140, qty: 1 }
  ];
  const billedMixed = pricing.computeTotals(mixedItems, 'FLAT50');
  const invMixed = invoice.computeInvoiceFigures({ items: mixedItems, coupon: 'FLAT50' });
  assert.equal(invMixed.subtotal, 755);
  assert.equal(invMixed.discount, 50);
  assert.equal(invMixed.taxable, 705);
  assert.equal(invMixed.tax, billedMixed.tax);
  assert.equal(invMixed.cgst + invMixed.sgst, invMixed.tax);
  assert.equal(invMixed.total, billedMixed.total);

  // 3. Decimal prices and odd-paisa CGST/SGST split
  const decItems = [{ id: 1, name: 'Spice', hsn: '0904', price: 19.99, qty: 3 }];
  const billedDec = pricing.computeTotals(decItems, '');
  const invDec = invoice.computeInvoiceFigures({ items: decItems, coupon: '' });
  assert.equal(invDec.subtotal, 59.97);
  assert.equal(invDec.tax, billedDec.tax);
  assert.equal(Math.round((invDec.cgst + invDec.sgst) * 100), Math.round(invDec.tax * 100));
  assert.equal(invDec.total, billedDec.total);

  // 4. Expired coupon (DIWALI20) is ignored consistently
  const expInv = invoice.computeInvoiceFigures({ items: sameRateItems, coupon: 'DIWALI20' });
  assert.equal(expInv.discount, 0);
  assert.equal(expInv.total, pricing.computeTotals(sameRateItems, 'DIWALI20').total);
});

test('Issue #1 HTTP & historical preservation: invoice generated after checkout matches and stays unchanged if price/HSN/coupon config changes', async () => {
  const srv = await createTestServer();
  const origHsn1006 = config.tax.hsnSlabs['1006'];
  const origSave10Active = config.coupons.SAVE10.active;
  try {
    // 1. Place order via checkout API (product 1: HSN 1006 5%, price 640; product 8: HSN 0902 18%, price 140; coupon SAVE10)
    const orderRes = await api(srv.baseUrl, 'POST', '/api/orders', {
      items: [
        { id: 1, qty: 1 },
        { id: 8, qty: 2 }
      ],
      coupon: 'SAVE10',
      paymentMode: 'cash'
    });
    assert.equal(orderRes.status, 201);
    const created = orderRes.data;
    assert.equal(created.items[0].gstRate, 5);
    assert.equal(created.items[1].gstRate, 18);

    // 2. Render invoice right after checkout -> matches order total with no reconciliation warning
    const invHtml1 = await api(srv.baseUrl, 'GET', `/orders/${created.id}/invoice`);
    assert.equal(invHtml1.status, 200);
    assert.match(invHtml1.data, new RegExp(`₹${created.total.toFixed(2)}`));
    assert.doesNotMatch(invHtml1.data, /Reconciliation Notice/);

    // 3. Mutate product catalog prices, HSN slab rate (1006: 5% -> 18%), and expire coupon SAVE10
    const db = JSON.parse(fs.readFileSync(srv.tmpDb, 'utf8'));
    db.products[0].price = 999;
    db.products[7].price = 500;
    fs.writeFileSync(srv.tmpDb, JSON.stringify(db, null, 2));
    config.tax.hsnSlabs['1006'] = 18;
    config.coupons.SAVE10.active = false;

    // 4. Re-open old invoice -> historical prices, GST rates (5% & 18%), discount, tax, and total are preserved!
    const invHtml2 = await api(srv.baseUrl, 'GET', `/orders/${created.id}/invoice`);
    assert.equal(invHtml2.status, 200);
    assert.match(invHtml2.data, new RegExp(`₹${created.total.toFixed(2)}`));
    assert.match(invHtml2.data, new RegExp(`₹${created.tax.toFixed(2)}`));
    assert.match(invHtml2.data, new RegExp(`-₹${created.discount.toFixed(2)}`));
    assert.doesNotMatch(invHtml2.data, /Reconciliation Notice/);
  } finally {
    config.tax.hsnSlabs['1006'] = origHsn1006;
    config.coupons.SAVE10.active = origSave10Active;
    await srv.close();
  }
});

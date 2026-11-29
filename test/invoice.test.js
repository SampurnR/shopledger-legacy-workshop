const assert = require('node:assert/strict');
const test = require('node:test');
const invoice = require('../lib/invoice');
const pricing = require('../lib/pricing');
const reports = require('../lib/reports');

function mixedSlabItems() {
  return [
    { id: 1, sku: 'RICE', name: 'Rice', hsn: '1006', price: 600, qty: 2 },
    { id: 2, sku: 'GHEE', name: 'Ghee', hsn: '0405', price: 800, qty: 1 }
  ];
}

function billedOrder() {
  return {
    id: 1001,
    date: '29/11/2026',
    status: 'completed',
    items: mixedSlabItems(),
    coupon: 'SAVE10',
    subtotal: 2000,
    discount: 150,
    tax: 144.30,
    total: 1994.30
  };
}

test('Invoice matches the billed total and discounted GST breakdown', () => {
  const order = billedOrder();
  const figures = invoice.computeInvoiceFigures(order);

  assert.equal(figures.subtotal, 2000);
  assert.equal(figures.total, 1994.30);
  assert.equal(figures.discount, 150);
  assert.equal(figures.tax, 144.30);
  assert.deepEqual([figures.cgst, figures.sgst], [72.15, 72.15]);
  assert.deepEqual(figures.rows.map(({ gstPercent, lineTax }) => [gstPercent, lineTax]), [
    [5, 55.50],
    [12, 88.80]
  ]);
});

test('Checkout caps SAVE10 and applies each HSN slab to the discounted line', () => {
  const { lines, ...totals } = pricing.computeTotals(mixedSlabItems(), 'SAVE10');

  assert.deepEqual(totals, {
    subtotal: 2000, discount: 150, taxable: 1850, tax: 144.30,
    cgst: 72.15, sgst: 72.15, total: 1994.30
  });
  assert.deepEqual(lines.map(({ gstPercent, discount, taxable, tax }) => ({
    gstPercent, discount, taxable, tax
  })), [
    { gstPercent: 5, discount: 90, taxable: 1110, tax: 55.50 },
    { gstPercent: 12, discount: 60, taxable: 740, tax: 88.80 }
  ]);
});

test('An invoice line with a stored whole-percentage GST rate uses that rate', () => {
  const items = [{ ...mixedSlabItems()[0], price: 101, qty: 1, gstRate: 1 }];
  const figures = invoice.computeInvoiceFigures({ items });

  assert.equal(figures.rows[0].gstPercent, 1);
  assert.equal(figures.rows[0].lineTax, 1.01);
  assert.equal(figures.tax, 1.01);
  assert.equal(figures.cgst, 0.51);
  assert.equal(figures.sgst, 0.50);
  assert.equal(figures.total, 102.01);
});

test('Printable invoice shows the billed GST and total without a reconciliation warning', () => {
  const html = invoice.render(billedOrder());

  assert.match(html, /CGST \+ SGST \(Total GST\)<\/td><td class="r">₹144\.30/);
  assert.match(html, /Invoice Total<\/td><td class="r">₹1994\.30/);
  assert.doesNotMatch(html, /Accountant Reconciliation Notice/);
});

test('A historical flat-rate bill keeps its billed 18% GST despite having an HSN code', () => {
  const order = {
    items: [{ ...mixedSlabItems()[0], price: 100, qty: 1 }],
    subtotal: 100,
    discount: 0,
    tax: 18,
    total: 118
  };
  const figures = invoice.computeInvoiceFigures(order);

  assert.equal(figures.total, 118);
  assert.equal(figures.tax, 18);
  assert.equal(figures.rows[0].gstPercent, 18);
  assert.equal(figures.rows[0].lineTax, 18);
});

test('Reconciliation compares the saved GST and total with invoice figures and skips cancellations', () => {
  const order = billedOrder();
  const result = reports.getGstReconciliation({
    orders: [order, { ...order, id: 1002, status: 'cancelled' }]
  });

  assert.deepEqual(result, {
    totalChecked: 1,
    mismatchCount: 0,
    totalDelta: 0,
    rows: [{
      orderId: 1001, date: '29/11/2026', customer: 'Walk-in', coupon: 'SAVE10',
      ledgerSubtotal: 2000, ledgerDiscount: 150, ledgerTax: 144.30, ledgerTotal: 1994.30,
      invoiceDiscount: 150, invoiceTax: 144.30, invoiceTotal: 1994.30,
      delta: 0, matched: true
    }]
  });
});

test('CURRENT BEHAVIOUR: a GST-only mismatch appears in reconciliation but has no invoice warning', () => {
  const order = {
    ...billedOrder(),
    items: [{ id: 3, name: 'Tea', hsn: '0902', price: 100, qty: 1 }],
    coupon: '',
    subtotal: 100,
    discount: 0,
    tax: 17.99,
    total: 118
  };
  const result = reports.getGstReconciliation({ orders: [order] });

  assert.equal(result.mismatchCount, 1);
  assert.equal(result.totalDelta, 0);
  assert.equal(result.rows[0].matched, false);
  assert.doesNotMatch(invoice.render(order), /Accountant Reconciliation Notice/);
});

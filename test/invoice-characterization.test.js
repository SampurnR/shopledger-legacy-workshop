const assert = require('node:assert/strict');
const test = require('node:test');

const invoice = require('../lib/invoice');
const orders = require('../lib/orders');
const pricing = require('../lib/pricing');
const reports = require('../lib/reports');

test('the printable invoice matches billed totals and per-line GST for a mixed-rate order with a coupon', () => {
  const items = [
    { name: 'Rice', hsn: '1006', price: 1000, qty: 1 },
    { name: 'Ghee', hsn: '0405', price: 1000, qty: 1 }
  ];
  const coupon = 'SAVE10';
  const billed = pricing.computeTotals(items, coupon);
  const order = orders.add({ orders: [], nextOrderId: 1 }, { items, coupon, ...billed });
  const printed = invoice.computeInvoiceFigures(order);

  assert.equal(printed.total, order.total, 'invoice total must match the recorded charge');
  assert.equal(printed.tax, order.tax);
  assert.equal(printed.discount, order.discount);
  assert.deepEqual([printed.cgst, printed.sgst], [78.63, 78.62]);
  assert.deepEqual(printed.rows.map(({ gstPercent, lineTax }) => [gstPercent, lineTax]), [[5, 46.25], [12, 111]]);

  const html = invoice.render(order);
  assert.match(html, /CGST \+ SGST \(Total GST\)<\/td><td class="r">₹157\.25/);
  assert.match(html, /Invoice Total<\/td><td class="r">₹2007\.25/);
  assert.doesNotMatch(html, /Accountant Reconciliation Notice/);
  assert.equal(reports.getGstReconciliation({ orders: [order] }).mismatchCount, 0);
});

test('checkout and invoice agree on the default GST rate without a coupon', () => {
  const items = [{ name: 'Unclassified item', price: 100, qty: 1 }];
  const billed = pricing.computeTotals(items, '');
  const printed = invoice.computeInvoiceFigures({ items });

  for (const figures of [billed, printed]) {
    const { subtotal, discount, tax, cgst, sgst, total } = figures;
    assert.deepEqual({ subtotal, discount, tax, cgst, sgst, total }, {
      subtotal: 100, discount: 0, tax: 18, cgst: 9, sgst: 9, total: 118
    });
  }
});

test('the invoice uses HSN rates and matches the recorded GST and total without a coupon', () => {
  const items = [
    { id: 1, name: 'Rice', hsn: '1006', price: 100, qty: 1 },
    { id: 2, name: 'Ghee', hsn: '0405', price: 100, qty: 2 }
  ];
  const billed = pricing.computeTotals(items, '');
  const db = { orders: [], nextOrderId: 1 };
  const order = orders.add(db, { items, date: '01/01/2022', ...billed });
  const printed = invoice.computeInvoiceFigures(order);

  assert.deepEqual(billed.lines.map(({ gstPercent, tax }) => [gstPercent, tax]), [[5, 5], [12, 24]]);
  assert.equal(order.tax, 29);
  assert.equal(order.total, 329);
  assert.equal(billed.cgst, 14.5);
  assert.equal(billed.sgst, 14.5);

  assert.deepEqual(printed.rows.map(({ hsn, gstPercent, lineTax }) => [hsn, gstPercent, lineTax]), [
    ['1006', 5, 5], ['0405', 12, 24]
  ]);
  assert.equal(printed.tax, 29);
  assert.equal(printed.cgst, 14.5);
  assert.equal(printed.sgst, 14.5);
  assert.equal(printed.total, 329);

  const html = invoice.render(order);
  assert.match(html, /CGST \+ SGST \(Total GST\)<\/td><td class="r">₹29\.00/);
  assert.match(html, /Invoice Total<\/td><td class="r">₹329\.00/);
  assert.doesNotMatch(html, /Accountant Reconciliation Notice/);
});

test('checkout and invoice apply the same percentage coupon cap before GST', () => {
  const items = [
    { name: 'Rice', hsn: '1006', price: 1000, qty: 1 },
    { name: 'Ghee', hsn: '0405', price: 1000, qty: 1 }
  ];
  const coupon = 'SAVE10';
  const billed = pricing.computeTotals(items, coupon);
  const { rows, ...printed } = invoice.computeInvoiceFigures({ items, coupon });

  assert.equal(billed.discount, 150);
  assert.equal(billed.taxable, 1850);
  assert.deepEqual(billed.lines.map(({ discount, taxable, tax }) => [discount, taxable, tax]), [
    [75, 925, 46.25], [75, 925, 111]
  ]);
  assert.equal(billed.tax, 157.25);
  assert.equal(billed.cgst, 78.63);
  assert.equal(billed.sgst, 78.62);
  assert.equal(billed.total, 2007.25);

  assert.deepEqual(rows.map(({ lineTax }) => lineTax), [46.25, 111]);
  assert.deepEqual(printed, { subtotal: 2000, discount: 150, tax: 157.25, cgst: 78.63, sgst: 78.62, total: 2007.25 });
});

test('a flat coupon reduces taxable value at checkout and on the invoice', () => {
  const items = [{ name: 'Unclassified item', price: 400, qty: 1 }];
  const coupon = 'FLAT50';
  const billed = pricing.computeTotals(items, coupon);
  const printed = invoice.computeInvoiceFigures({ items, coupon });

  assert.deepEqual([billed.discount, billed.tax, billed.total], [50, 63, 413]);
  assert.deepEqual([printed.discount, printed.tax, printed.total], [50, 63, 413]);
});

test('the invoice excludes coupons below the minimum or marked inactive', () => {
  const cases = [
    { coupon: 'FLAT50', price: 100, invoiceTotal: 118 },
    { coupon: 'DIWALI20', price: 1000, invoiceTotal: 1180 }
  ];

  for (const { coupon, price, invoiceTotal } of cases) {
    const items = [{ name: 'Unclassified item', price, qty: 1 }];
    const billed = pricing.computeTotals(items, coupon);
    const printed = invoice.computeInvoiceFigures({ items, coupon });

    assert.equal(billed.discount, 0, coupon);
    assert.equal(printed.discount, 0, coupon);
    assert.equal(printed.total, invoiceTotal, coupon);
  }
});

test('the invoice handles stored percentage, decimal, and zero GST rates like checkout', () => {
  const items = [
    { name: 'Percentage rate', price: 100, qty: 1, gstRate: 5 },
    { name: 'Decimal rate', price: 100, qty: 1, gstRate: 0.05 },
    { name: 'Zero rate', price: 100, qty: 1, gstRate: 0 }
  ];
  const billed = pricing.computeTotals(items, '');
  const printed = invoice.computeInvoiceFigures({ items });

  assert.deepEqual(billed.lines.map(({ gstPercent, tax }) => [gstPercent, tax]), [[5, 5], [5, 5], [0, 0]]);
  assert.deepEqual(printed.rows.map(({ gstPercent, lineTax }) => [gstPercent, lineTax]), [[5, 5], [5, 5], [0, 0]]);
});

test('invoice GST adds up rounded line taxes the same way as checkout', () => {
  const items = ['First item', 'Second item', 'Third item'].map((name) => ({
    name, price: 10.10, qty: 1, gstRate: 5
  }));
  const billed = pricing.computeTotals(items, '');
  const printed = invoice.computeInvoiceFigures({ items });

  assert.deepEqual(printed.rows.map(({ lineTax }) => lineTax), [0.51, 0.51, 0.51]);
  assert.deepEqual([billed.tax, billed.total], [1.53, 31.83]);
  assert.deepEqual([printed.tax, printed.cgst, printed.sgst, printed.total], [1.53, 0.77, 0.76, 31.83]);
});

test('CURRENT BEHAVIOUR: a GST-only mismatch is flagged by reconciliation without a printable invoice notice', () => {
  const order = {
    id: 1,
    items: [{ name: 'Unclassified item', price: 100, qty: 1 }],
    subtotal: 100,
    discount: 0,
    tax: 5,
    total: 118
  };
  // Keep the totals equal to isolate the tax comparison.
  const report = reports.getGstReconciliation({ orders: [order] });

  assert.equal(report.totalChecked, 1);
  assert.equal(report.mismatchCount, 1);
  assert.equal(report.totalDelta, 0);
  const [row] = report.rows;
  assert.deepEqual([row.ledgerTax, row.invoiceTax, row.delta, row.matched], [5, 18, 0, false]);
  assert.doesNotMatch(invoice.render(order), /Accountant Reconciliation Notice/);
});

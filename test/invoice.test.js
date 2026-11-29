const test = require('node:test');
const assert = require('node:assert/strict');
const pricing = require('../lib/pricing');
const invoice = require('../lib/invoice');
const reports = require('../lib/reports');

function item(name, hsn, price, qty = 1) {
  return { name, hsn, price, qty };
}

function mixedCart() {
  return [item('Rice', '1006', 250, 2), item('Ghee', '0405', 500)];
}

test('checkout allocates SAVE10 across items before applying their HSN slabs', () => {
  const bill = pricing.computeTotals(mixedCart(), 'SAVE10');
  assert.equal(bill.subtotal, 1000);
  assert.equal(bill.discount, 100);
  assert.equal(bill.taxable, 900);
  assert.deepEqual(bill.lines.map(line => [line.discount, line.gstPercent, line.tax]), [
    [50, 5, 22.5], [50, 12, 54]
  ]);
  assert.equal(bill.tax, 76.5);
  assert.equal(bill.cgst, 38.25);
  assert.equal(bill.sgst, 38.25);
  assert.equal(bill.total, 976.5);
});

test('printable invoice uses the billed HSN rates and applies the coupon before GST', () => {
  const order = { id: 1, items: mixedCart(), coupon: 'SAVE10', subtotal: 1000,
    discount: 100, tax: 76.5, total: 976.5 };
  const figures = invoice.computeInvoiceFigures(order);
  assert.deepEqual(figures.rows.map(row => [row.gstPercent, row.lineTax]), [[5, 22.5], [12, 54]]);
  assert.equal(figures.tax, 76.5);
  assert.equal(figures.cgst, 38.25);
  assert.equal(figures.sgst, 38.25);
  assert.equal(figures.discount, 100);
  assert.equal(figures.total, 976.5);
  const html = invoice.render(order);
  assert.match(html, /Invoice Total<\/td>.*?₹976\.50/);
  assert.doesNotMatch(html, /Accountant Reconciliation Notice/);
});

test('invoice applies the same SAVE10 cap as checkout', () => {
  const items = [item('Tea', '0902', 2000)];
  const bill = pricing.computeTotals(items, 'SAVE10');
  const printed = invoice.computeInvoiceFigures({ items, coupon: 'SAVE10' });
  assert.deepEqual([bill.discount, bill.tax, bill.total], [150, 333, 2183]);
  assert.deepEqual([printed.discount, printed.tax, printed.total], [150, 333, 2183]);
});

test('reconciliation matches both GST and total for a SAVE10 order', () => {
  const items = [item('Tea', '0902', 500)];
  const bill = pricing.computeTotals(items, 'SAVE10');
  const order = { ...bill, id: 1, items, coupon: 'SAVE10' };
  const printed = invoice.computeInvoiceFigures(order);
  assert.deepEqual([bill.tax, bill.total, printed.tax, printed.total], [81, 531, 81, 531]);
  const report = reports.getGstReconciliation({ orders: [order] });
  assert.equal(report.mismatchCount, 0);
  assert.equal(report.rows[0].matched, true);
  assert.equal(report.totalDelta, 0);
  assert.doesNotMatch(invoice.render(order), /Accountant Reconciliation Notice/);
});

test('checkout and invoice assign the odd GST paise to the same half', () => {
  const items = [item('Tea', '0902', 10.05)];
  const bill = pricing.computeTotals(items, '');
  const printed = invoice.computeInvoiceFigures({ items });
  assert.deepEqual([bill.tax, bill.cgst, bill.sgst, bill.total], [1.81, 0.91, 0.90, 11.86]);
  assert.deepEqual([printed.tax, printed.cgst, printed.sgst, printed.total], [1.81, 0.91, 0.90, 11.86]);
});

test('printable invoice matches the billed total and GST for an order line stored with its HSN', () => {
  const order = {
    id: 1009,
    items: [item('Rice', '1006', 640, 2)],
    subtotal: 1280,
    discount: 0,
    tax: 64,
    total: 1344
  };

  const figures = invoice.computeInvoiceFigures(order);
  assert.deepEqual(
    [figures.total, figures.tax, figures.rows[0].gstPercent, figures.rows[0].lineTax],
    [1344, 64, 5, 64]
  );
  const html = invoice.render(order);
  assert.match(html, /Invoice Total<\/td><td class="r">₹1344\.00/);
  assert.match(html, /\(Total GST\)<\/td><td class="r">₹64\.00/);
});

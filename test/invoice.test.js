const test = require('node:test');
const assert = require('node:assert/strict');
const invoice = require('../lib/invoice');
const pricing = require('../lib/pricing');

// The stored orders contain HSNs but no gstRate override. Keeping gstRate
// undefined models that persisted shape while making the optional field clear.
function line(name, hsn, price, qty) {
  return { name, hsn, price, qty, gstRate: undefined };
}

const cases = [
  {
    name: 'order #1001, 5% and 18% HSN lines, no coupon',
    items: [line('Masala Chai', '0902', 140, 2), line('Toor Dal', '0713', 165, 2)],
    coupon: '',
    checkout: { subtotal: 610, discount: 0, tax: 66.9, total: 676.9 },
    invoice: { subtotal: 610, discount: 0, tax: 66.9, total: 676.9 }
  },
  {
    name: 'order #1002, SAVE10',
    items: [line('Basmati Rice', '1006', 640, 1), line('Sunflower Oil', '1512', 190, 2)],
    coupon: 'SAVE10',
    checkout: { subtotal: 1020, discount: 102, tax: 45.9, total: 963.9 },
    invoice: { subtotal: 1020, discount: 102, tax: 45.9, total: 963.9 }
  },
  {
    name: 'order #1004, SAVE10 capped at ₹150',
    items: [line('Groundnut Oil', '1508', 1120, 2)],
    coupon: 'SAVE10',
    checkout: { subtotal: 2240, discount: 150, tax: 104.5, total: 2194.5 },
    invoice: { subtotal: 2240, discount: 150, tax: 104.5, total: 2194.5 }
  },
  {
    name: 'order #1008, all 18% HSN lines, no coupon',
    items: [line('Masala Chai', '0902', 140, 1), line('Kokum Sherbet', '2106', 180, 2)],
    coupon: '',
    checkout: { subtotal: 500, discount: 0, tax: 90, total: 590 },
    invoice: { subtotal: 500, discount: 0, tax: 90, total: 590 }
  }
];

for (const example of cases) {
  test(`INVOICE MATCHES CHECKOUT: ${example.name}`, () => {
    const checkout = pricing.computeTotals(example.items, example.coupon);
    const invoiceResult = invoice.computeInvoiceFigures({
      items: example.items,
      coupon: example.coupon
    });

    assert.deepEqual(
      { subtotal: checkout.subtotal, discount: checkout.discount, tax: checkout.tax, total: checkout.total },
      example.checkout
    );
    assert.deepEqual(
      { subtotal: invoiceResult.subtotal, discount: invoiceResult.discount, tax: invoiceResult.tax, total: invoiceResult.total },
      example.invoice
    );
    assert.deepEqual(
      invoiceResult.rows.map(row => ({ gstPercent: row.gstPercent, lineTax: row.lineTax })),
      checkout.lines.map(row => ({ gstPercent: row.gstPercent, lineTax: row.tax }))
    );
  });
}

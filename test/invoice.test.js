const test = require('node:test');
const assert = require('node:assert/strict');

const invoice = require('../lib/invoice');
const pricing = require('../lib/pricing');

function line(id, name, price, qty, hsn, gstRate) {
  return { id, name, sku: 'SKU-' + id, price, qty, hsn, gstRate };
}

const cases = [
  {
    name: 'CURRENT BEHAVIOUR: #1001-style mixed 5% and 12% invoice without coupon',
    order: {
      id: 1001,
      coupon: '',
      items: [
        line(1, 'Indrayani Basmati Rice 5kg', 640, 1, '1006', 5),
        line(6, 'A2 Gir Cow Ghee 500ml', 450, 1, '0405', 12)
      ]
    },
    expected: {
      subtotal: 1090,
      discount: 0,
      tax: 86,
      cgst: 43,
      sgst: 43,
      total: 1176,
      rows: [
        { name: 'Indrayani Basmati Rice 5kg', sku: 'SKU-1', hsn: '1006', qty: 1, price: 640, gstPercent: 5, line: 640, lineTax: 32 },
        { name: 'A2 Gir Cow Ghee 500ml', sku: 'SKU-6', hsn: '0405', qty: 1, price: 450, gstPercent: 12, line: 450, lineTax: 54 }
      ]
    },
    priced: { subtotal: 1090, discount: 0, tax: 86, total: 1176 }
  },
  {
    name: 'CURRENT BEHAVIOUR: #1002-style SAVE10 invoice applies capped subtotal discount before tax',
    order: {
      id: 1002,
      coupon: 'SAVE10',
      items: [
        line(1, 'Indrayani Basmati Rice 5kg', 640, 1, '1006', 5),
        line(4, 'Cold-Pressed Sunflower Oil 1L', 190, 2, '1512', 5)
      ]
    },
    expected: {
      subtotal: 1020,
      discount: 102,
      tax: 45.9,
      cgst: 22.95,
      sgst: 22.95,
      total: 963.9,
      rows: [
        { name: 'Indrayani Basmati Rice 5kg', sku: 'SKU-1', hsn: '1006', qty: 1, price: 640, gstPercent: 5, line: 640, lineTax: 28.8 },
        { name: 'Cold-Pressed Sunflower Oil 1L', sku: 'SKU-4', hsn: '1512', qty: 2, price: 190, gstPercent: 5, line: 380, lineTax: 17.1 }
      ]
    },
    priced: { subtotal: 1020, discount: 102, tax: 45.9, total: 963.9 }
  },
  {
    name: 'CURRENT BEHAVIOUR: #1004-style SAVE10 invoice applies the ₹150 discount cap before tax',
    order: {
      id: 1004,
      coupon: 'SAVE10',
      items: [line(5, 'Cold-Pressed Groundnut Oil 5L', 1120, 2, '1508', 5)]
    },
    expected: {
      subtotal: 2240,
      discount: 150,
      tax: 104.5,
      cgst: 52.25,
      sgst: 52.25,
      total: 2194.5,
      rows: [
        { name: 'Cold-Pressed Groundnut Oil 5L', sku: 'SKU-5', hsn: '1508', qty: 2, price: 1120, gstPercent: 5, line: 2240, lineTax: 104.5 }
      ]
    },
    priced: { subtotal: 2240, discount: 150, tax: 104.5, total: 2194.5 }
  },
  {
    name: 'CURRENT BEHAVIOUR: #1008-style all-18% invoice without coupon matches pricing',
    order: {
      id: 1008,
      coupon: '',
      items: [
        line(8, 'Assam CTC Masala Chai 250g', 140, 1, '0902', 18),
        line(12, 'Kokum Sherbet Concentrate 750ml', 180, 2, '2106', 18)
      ]
    },
    expected: {
      subtotal: 500,
      discount: 0,
      tax: 90,
      cgst: 45,
      sgst: 45,
      total: 590,
      rows: [
        { name: 'Assam CTC Masala Chai 250g', sku: 'SKU-8', hsn: '0902', qty: 1, price: 140, gstPercent: 18, line: 140, lineTax: 25.2 },
        { name: 'Kokum Sherbet Concentrate 750ml', sku: 'SKU-12', hsn: '2106', qty: 2, price: 180, gstPercent: 18, line: 360, lineTax: 64.8 }
      ]
    },
    priced: { subtotal: 500, discount: 0, tax: 90, total: 590 }
  }
];

for (const fixture of cases) {
  test(fixture.name, () => {
    const invoiceFigures = invoice.computeInvoiceFigures(fixture.order);
    const pricingTotals = pricing.computeTotals(fixture.order.items, fixture.order.coupon);

    assert.deepEqual(invoiceFigures, fixture.expected);
    assert.deepEqual(
      {
        subtotal: pricingTotals.subtotal,
        discount: pricingTotals.discount,
        tax: pricingTotals.tax,
        total: pricingTotals.total
      },
      fixture.priced
    );
  });
}

test('invoice matches checkout for capped SAVE10 order', () => {
  const order = {
    id: 1004,
    coupon: 'SAVE10',
    items: [line(5, 'Cold-Pressed Groundnut Oil 5L', 1120, 2, '1508', 5)]
  };
  const invoiceFigures = invoice.computeInvoiceFigures(order);
  const pricingTotals = pricing.computeTotals(order.items, order.coupon);

  assert.deepEqual(
    {
      subtotal: invoiceFigures.subtotal,
      discount: invoiceFigures.discount,
      tax: invoiceFigures.tax,
      cgst: invoiceFigures.cgst,
      sgst: invoiceFigures.sgst,
      total: invoiceFigures.total,
      rowGstPercent: invoiceFigures.rows[0].gstPercent,
      rowGst: invoiceFigures.rows[0].lineTax
    },
    {
      subtotal: pricingTotals.subtotal,
      discount: pricingTotals.discount,
      tax: pricingTotals.tax,
      cgst: pricingTotals.cgst,
      sgst: pricingTotals.sgst,
      total: pricingTotals.total,
      rowGstPercent: pricingTotals.lines[0].gstPercent,
      rowGst: pricingTotals.lines[0].tax
    }
  );
});

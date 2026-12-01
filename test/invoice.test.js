const test = require('node:test');
const assert = require('node:assert/strict');

const invoice = require('../lib/invoice');
const pricing = require('../lib/pricing');

function assertFigures(order) {
  const inv = invoice.computeInvoiceFigures(order);
  const priced = pricing.computeTotals(order.items, order.coupon || '');
  return { inv, priced };
}

test('CURRENT BEHAVIOUR: #1001 mixes 18% and 5% items with no coupon', () => {
  const order = {
    id: 1001,
    coupon: '',
    items: [
      { id: 8, sku: 'BEV-001', name: 'Assam CTC Masala Chai 250g', hsn: '0902', price: 140, qty: 2, gstRate: 18 },
      { id: 2, sku: 'GRN-002', name: 'Unpolished Toor Dal 1kg', hsn: '0713', price: 165, qty: 2, gstRate: 5 }
    ]
  };

  const { inv, priced } = assertFigures(order);
  assert.deepEqual(
    { subtotal: inv.subtotal, discount: inv.discount, tax: inv.tax, cgst: inv.cgst, sgst: inv.sgst, total: inv.total },
    { subtotal: 610, discount: 0, tax: 66.9, cgst: 33.45, sgst: 33.45, total: 676.9 }
  );
  assert.deepEqual(inv.rows.map(r => [r.gstPercent, r.line, r.lineTax]), [[18, 280, 50.4], [5, 330, 16.5]]);
  assert.deepEqual(
    { subtotal: priced.subtotal, discount: priced.discount, tax: priced.tax, cgst: priced.cgst, sgst: priced.sgst, total: priced.total },
    { subtotal: 610, discount: 0, tax: 66.9, cgst: 33.45, sgst: 33.45, total: 676.9 }
  );
});

test('CURRENT BEHAVIOUR: #1002 SAVE10 uses 5% lines and checkout discount before tax', () => {
  const order = {
    id: 1002,
    coupon: 'SAVE10',
    items: [
      { id: 1, sku: 'GRN-001', name: 'Indrayani Basmati Rice 5kg', hsn: '1006', price: 640, qty: 1, gstRate: 5 },
      { id: 4, sku: 'OIL-001', name: 'Cold-Pressed Sunflower Oil 1L', hsn: '1512', price: 190, qty: 2, gstRate: 5 }
    ]
  };

  const { inv, priced } = assertFigures(order);
  assert.deepEqual(
    { subtotal: inv.subtotal, discount: inv.discount, tax: inv.tax, cgst: inv.cgst, sgst: inv.sgst, total: inv.total },
    { subtotal: 1020, discount: 102, tax: 45.9, cgst: 22.95, sgst: 22.95, total: 963.9 }
  );
  assert.deepEqual(inv.rows.map(r => [r.gstPercent, r.line, r.lineTax]), [[5, 640, 28.8], [5, 380, 17.1]]);
  assert.deepEqual(
    { subtotal: priced.subtotal, discount: priced.discount, tax: priced.tax, cgst: priced.cgst, sgst: priced.sgst, total: priced.total },
    { subtotal: 1020, discount: 102, tax: 45.9, cgst: 22.95, sgst: 22.95, total: 963.9 }
  );
});

test('CURRENT BEHAVIOUR: #1004 SAVE10 applies the configured ₹150 cap before 5% tax', () => {
  const order = {
    id: 1004,
    coupon: 'SAVE10',
    items: [
      { id: 5, sku: 'OIL-002', name: 'Cold-Pressed Groundnut Oil 5L', hsn: '1508', price: 1120, qty: 2, gstRate: 5 }
    ]
  };

  const { inv, priced } = assertFigures(order);
  assert.deepEqual(
    { subtotal: inv.subtotal, discount: inv.discount, tax: inv.tax, cgst: inv.cgst, sgst: inv.sgst, total: inv.total },
    { subtotal: 2240, discount: 150, tax: 104.5, cgst: 52.25, sgst: 52.25, total: 2194.5 }
  );
  assert.deepEqual(inv.rows.map(r => [r.gstPercent, r.line, r.lineTax]), [[5, 2240, 104.5]]);
  assert.deepEqual(
    { subtotal: priced.subtotal, discount: priced.discount, taxable: priced.taxable, tax: priced.tax, cgst: priced.cgst, sgst: priced.sgst, total: priced.total },
    { subtotal: 2240, discount: 150, taxable: 2090, tax: 104.5, cgst: 52.25, sgst: 52.25, total: 2194.5 }
  );
});

test('CURRENT BEHAVIOUR: #1008 uses 18% GST on all lines with no coupon', () => {
  const order = {
    id: 1008,
    coupon: '',
    items: [
      { id: 8, sku: 'BEV-001', name: 'Assam CTC Masala Chai 250g', hsn: '0902', price: 140, qty: 1, gstRate: 18 },
      { id: 12, sku: 'BEV-003', name: 'Kokum Sherbet Concentrate 750ml', hsn: '2106', price: 180, qty: 2, gstRate: 18 }
    ]
  };

  const { inv, priced } = assertFigures(order);
  assert.deepEqual(
    { subtotal: inv.subtotal, discount: inv.discount, tax: inv.tax, cgst: inv.cgst, sgst: inv.sgst, total: inv.total },
    { subtotal: 500, discount: 0, tax: 90, cgst: 45, sgst: 45, total: 590 }
  );
  assert.deepEqual(inv.rows.map(r => [r.gstPercent, r.line, r.lineTax]), [[18, 140, 25.2], [18, 360, 64.8]]);
  assert.deepEqual(
    { subtotal: priced.subtotal, discount: priced.discount, tax: priced.tax, cgst: priced.cgst, sgst: priced.sgst, total: priced.total },
    { subtotal: 500, discount: 0, tax: 90, cgst: 45, sgst: 45, total: 590 }
  );
});

test('CORRECT BEHAVIOUR: invoice matches checkout for #1004 SAVE10 with the ₹150 cap', () => {
  const order = {
    id: 1004,
    coupon: 'SAVE10',
    items: [
      { id: 5, sku: 'OIL-002', name: 'Cold-Pressed Groundnut Oil 5L', hsn: '1508', price: 1120, qty: 2, gstRate: 5 }
    ]
  };

  const { inv, priced } = assertFigures(order);
  assert.deepEqual(
    {
      subtotal: inv.subtotal,
      discount: inv.discount,
      taxable: inv.subtotal - inv.discount,
      tax: inv.tax,
      cgst: inv.cgst,
      sgst: inv.sgst,
      total: inv.total
    },
    {
      subtotal: priced.subtotal,
      discount: priced.discount,
      taxable: priced.taxable,
      tax: priced.tax,
      cgst: priced.cgst,
      sgst: priced.sgst,
      total: priced.total
    }
  );
});

var test = require('node:test');
var assert = require('node:assert/strict');

var invoice = require('../lib/invoice');
var pricing = require('../lib/pricing');

function mixedHsnItems() {
  return [
    { id: 1, name: 'Rice', sku: 'RICE-1', hsn: '1006', price: 500, qty: 1 },
    { id: 2, name: 'Tea', sku: 'TEA-1', hsn: '0902', price: 500, qty: 1 }
  ];
}

test('invoice figures match the billed order totals and HSN GST breakdown', function () {
  var items = mixedHsnItems();
  var ledgerTotals = pricing.computeTotals(items, 'SAVE10');
  var invoiceFigures = invoice.computeInvoiceFigures({
    items: items,
    coupon: 'SAVE10',
    subtotal: ledgerTotals.subtotal,
    discount: ledgerTotals.discount,
    tax: ledgerTotals.tax,
    total: ledgerTotals.total
  });

  assert.deepEqual(ledgerTotals, {
    subtotal: 1000,
    discount: 100,
    taxable: 900,
    tax: 103.5,
    cgst: 51.75,
    sgst: 51.75,
    total: 1003.5,
    lines: [
      { id: 1, name: 'Rice', hsn: '1006', gstPercent: 5, gross: 500, discount: 50, taxable: 450, tax: 22.5, net: 472.5 },
      { id: 2, name: 'Tea', hsn: '0902', gstPercent: 18, gross: 500, discount: 50, taxable: 450, tax: 81, net: 531 }
    ]
  });
  assert.deepEqual(invoiceFigures, {
    subtotal: 1000,
    discount: 100,
    tax: 103.5,
    cgst: 51.75,
    sgst: 51.75,
    total: 1003.5,
    rows: [
      { name: 'Rice', sku: 'RICE-1', hsn: '1006', qty: 1, price: 500, gstPercent: 5, line: 500, lineTax: 22.5 },
      { name: 'Tea', sku: 'TEA-1', hsn: '0902', qty: 1, price: 500, gstPercent: 18, line: 500, lineTax: 81 }
    ]
  });
  assert.equal(invoiceFigures.total, ledgerTotals.total);
  assert.equal(invoiceFigures.tax, ledgerTotals.tax);
});

test('invoice applies the same capped percentage coupon discount as the billed order', function () {
  var items = [{ id: 1, name: 'Rice', hsn: '1006', price: 3000, qty: 1 }];
  var ledgerTotals = pricing.computeTotals(items, 'SAVE10');
  var invoiceFigures = invoice.computeInvoiceFigures({ items: items, coupon: 'SAVE10' });

  assert.equal(ledgerTotals.discount, 150);
  assert.equal(invoiceFigures.discount, 150);
  assert.equal(ledgerTotals.total, 2992.5);
  assert.equal(invoiceFigures.total, 2992.5);
});

test('invoice honors a decimal gstRate using the same interpretation as pricing', function () {
  var items = [{ id: 1, name: 'Rice', hsn: '1006', price: 1000, qty: 1, gstRate: 0.05 }];
  var ledgerTotals = pricing.computeTotals(items, '');
  var invoiceFigures = invoice.computeInvoiceFigures({ items: items, coupon: '' });

  assert.equal(ledgerTotals.tax, 50);
  assert.equal(ledgerTotals.total, 1050);
  assert.equal(invoiceFigures.rows[0].gstPercent, 5);
  assert.equal(invoiceFigures.tax, 50);
  assert.equal(invoiceFigures.total, 1050);
});

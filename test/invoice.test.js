var test = require('node:test');
var assert = require('node:assert/strict');
var invoice = require('../lib/invoice');

// These fixtures deliberately duplicate only the order facts needed for invoice
// calculation. Tests must not read or write data/db.json.
function order(id, coupon, items) {
  return { id: id, coupon: coupon, items: items };
}

test('CURRENT BEHAVIOUR: invoice uses HSN GST rates for mixed-rate order #1001', function () {
  var figures = invoice.computeInvoiceFigures(order(1001, '', [
    { id: 8, name: 'Assam CTC Masala Chai 250g', hsn: '0902', price: 140, qty: 2 },
    { id: 2, name: 'Unpolished Toor Dal 1kg', hsn: '0713', price: 165, qty: 2 }
  ]));

  assert.deepEqual(figures, {
    subtotal: 610,
    discount: 0,
    tax: 66.9,
    cgst: 33.45,
    sgst: 33.45,
    total: 676.9,
    rows: [
      { name: 'Assam CTC Masala Chai 250g', sku: '-', hsn: '0902', qty: 2, price: 140, gstPercent: 18, line: 280, lineTax: 50.4 },
      { name: 'Unpolished Toor Dal 1kg', sku: '-', hsn: '0713', qty: 2, price: 165, gstPercent: 5, line: 330, lineTax: 16.5 }
    ]
  });
});

test('CURRENT BEHAVIOUR: invoice applies SAVE10 before HSN GST for order #1002', function () {
  var figures = invoice.computeInvoiceFigures(order(1002, 'SAVE10', [
    { id: 1, name: 'Indrayani Basmati Rice 5kg', hsn: '1006', price: 640, qty: 1 },
    { id: 4, name: 'Cold-Pressed Sunflower Oil 1L', hsn: '1512', price: 190, qty: 2 }
  ]));

  assert.equal(figures.subtotal, 1020);
  assert.equal(figures.discount, 102);
  assert.equal(figures.tax, 45.9);
  assert.equal(figures.cgst, 22.95);
  assert.equal(figures.sgst, 22.95);
  assert.equal(figures.total, 963.9);
});

test('CURRENT BEHAVIOUR: invoice honors the SAVE10 maximum discount for order #1004', function () {
  var figures = invoice.computeInvoiceFigures(order(1004, 'SAVE10', [
    { id: 5, name: 'Cold-Pressed Groundnut Oil 5L', hsn: '1508', price: 1120, qty: 2 }
  ]));

  assert.equal(figures.subtotal, 2240);
  assert.equal(figures.discount, 150);
  assert.equal(figures.tax, 104.5);
  assert.equal(figures.total, 2194.5);
});

test('CURRENT BEHAVIOUR: invoice keeps an all-18-percent non-coupon order unchanged', function () {
  var figures = invoice.computeInvoiceFigures(order(1008, '', [
    { id: 8, name: 'Assam CTC Masala Chai 250g', hsn: '0902', price: 140, qty: 1 },
    { id: 12, name: 'Kokum Sherbet Concentrate 750ml', hsn: '2106', price: 180, qty: 2 }
  ]));

  assert.equal(figures.tax, 90);
  assert.equal(figures.total, 590);
});

test('CURRENT BEHAVIOUR: discounted line GST is lower than gross times its displayed HSN rate', function () {
  var figures = invoice.computeInvoiceFigures(order(1002, 'SAVE10', [
    { id: 1, name: 'Indrayani Basmati Rice 5kg', hsn: '1006', price: 640, qty: 1 },
    { id: 4, name: 'Cold-Pressed Sunflower Oil 1L', hsn: '1512', price: 190, qty: 2 }
  ]));

  // The printed rows retain gross line amounts while GST is calculated after
  // the proportional cart discount. This can look inconsistent per row.
  assert.deepEqual(figures.rows.map(function (row) {
    return { line: row.line, gstPercent: row.gstPercent, lineTax: row.lineTax };
  }), [
    { line: 640, gstPercent: 5, lineTax: 28.8 },
    { line: 380, gstPercent: 5, lineTax: 17.1 }
  ]);
});

test('CURRENT BEHAVIOUR: render shows a reconciliation warning when order.total is absent', function () {
  var html = invoice.render(order(9999, '', [
    { id: 8, name: 'Assam CTC Masala Chai 250g', hsn: '0902', price: 140, qty: 1 }
  ]));

  // render treats an omitted ledger total as NaN, so a warning is printed.
  assert.match(html, /Accountant Reconciliation Notice/);
  assert.match(html, /Invoice computed total \(₹165\.20\).*Order Ledger recorded total \(₹NaN\)/);
});

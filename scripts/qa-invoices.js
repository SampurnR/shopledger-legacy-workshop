var fs = require('fs');
var path = require('path');
var invoice = require('../lib/invoice');

var dbPath = path.join(__dirname, '..', 'data', 'db.json');
var db = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
var orders = db.orders || [];
var fields = ['subtotal', 'discount', 'tax', 'total'];
var failures = 0;

if (!orders.length) {
  console.error('No orders found in data/db.json.');
  process.exit(1);
}

orders.forEach(function (order) {
  var figures = invoice.computeInvoiceFigures(order);
  var mismatches = [];

  fields.forEach(function (field) {
    var expected = Math.round((Number(order[field]) + 1e-9) * 100) / 100;
    var actual = figures[field];
    if (Math.abs(actual - expected) >= 0.005) {
      mismatches.push(field + ': checkout ' + expected.toFixed(2) + ', invoice ' + actual.toFixed(2));
    }
  });

  if (invoice.render(order).indexOf('<div class="warn-box">') !== -1) {
    mismatches.push('invoice render contains reconciliation warning');
  }

  if (mismatches.length) {
    failures++;
    console.error('FAIL Order #' + order.id + ' [' + (order.coupon || 'no coupon') + ']: ' + mismatches.join('; '));
  } else {
    console.log('PASS Order #' + order.id + ' [' + (order.coupon || 'no coupon') + ']: checkout and invoice totals match');
  }
});

console.log((orders.length - failures) + '/' + orders.length + ' invoices matched checkout.');
if (failures) process.exitCode = 1;

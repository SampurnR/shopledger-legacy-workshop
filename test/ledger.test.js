var assert = require('assert');
var ledger = require('../lib/ledger');
var store = require('../lib/store');

function runTest(name, fn) {
  fn();
  console.log('PASS: ' + name);
}

// 1. Existing customer balance behavior
runTest('listCustomers calculates openingBalance + totalBilled - totalSettled', function () {
  var db = store.read();
  var customers = ledger.listCustomers(db);
  var meera = customers.filter(function (c) { return c.id === 1; })[0];

  assert.ok(meera, 'Meera Joshi should exist in db.json');
  assert.strictEqual(meera.balance, 1232.01);
});

// 2. String amount input does not concatenate totalSettled
runTest('recordSettlement handles string amount input numerically without concatenation', function () {
  var db = JSON.parse(JSON.stringify(store.read()));
  var res = ledger.recordSettlement(db, 1, '500', 'upi', 'String input test');

  assert.strictEqual(res.ok, true);
  assert.strictEqual(typeof res.customer.totalSettled, 'number');
  assert.strictEqual(res.customer.totalSettled, 1700);
  assert.strictEqual(res.customer.balance, 732.01);
  assert.strictEqual(res.settlement.amount, 500);
});

// 3. Numeric settlement calculation (including decimals)
runTest('recordSettlement handles numeric decimal amounts accurately', function () {
  var db = JSON.parse(JSON.stringify(store.read()));
  var res = ledger.recordSettlement(db, 1, 232.01, 'cash', 'Decimal settlement');

  assert.strictEqual(res.ok, true);
  assert.strictEqual(res.customer.totalSettled, 1432.01);
  assert.strictEqual(res.customer.balance, 1000);
});

// 4. Invalid, zero, and negative settlement amounts are rejected
runTest('recordSettlement rejects non-numeric, zero, and negative amounts', function () {
  var db = JSON.parse(JSON.stringify(store.read()));
  var invalidInputs = [0, '0', -100, '-50', 'abc', '', null, undefined, NaN, Infinity, true];

  invalidInputs.forEach(function (val) {
    var res = ledger.recordSettlement(db, 1, val, 'cash', 'Invalid');
    assert.strictEqual(res.ok, false, 'Expected rejection for amount: ' + String(val));
  });

  // Ensure customer record was never mutated
  var meera = ledger.findCustomer(db, 1);
  assert.strictEqual(meera.totalSettled, 1200);
});

console.log('All ledger regression tests passed.');

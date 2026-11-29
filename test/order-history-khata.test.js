var assert = require('node:assert/strict');
var test = require('node:test');
var sample = require('../data/db.json');
var dates = require('../lib/dates');
var orders = require('../lib/orders');
var ledger = require('../lib/ledger');

function orderIds(filters) {
  return orders.list(sample, filters).map(function (order) { return order.id; });
}

test('Order History sorts across months and years, newest first', function () {
  assert.deepEqual(orderIds(), [1008, 1007, 1006, 1005, 1004, 1003, 1002, 1001]);
});

test('Order History accepts inclusive and one-sided date filters', function () {
  assert.deepEqual(orderIds({ from: '2022-01-01', to: '2022-01-31' }), [1004, 1003, 1002]);
  assert.deepEqual(orderIds({ from: '05/01/2022', to: '2022-01-30' }), [1004, 1003, 1002]);
  assert.deepEqual(orderIds({ from: '2022-03-04' }), [1008, 1007]);
  assert.deepEqual(orderIds({ to: '2021-12-28' }), [1001]);
});

test('Fiscal year rolls over in April for both date formats', function () {
  assert.equal(dates.getFiscalYear('31/03/2022'), 'FY21-22');
  assert.equal(dates.getFiscalYear('2022-04-01'), 'FY22-23');
});

test('Khata adds form payments numerically and rounds to paise', function () {
  var db = structuredClone(sample);
  var result = ledger.recordSettlement(db, 1, '500');
  assert.equal(result.ok, true);
  assert.equal(result.settlement.amount, 500);
  assert.equal(result.customer.totalSettled, 1700);
  assert.equal(result.customer.balance, 732.01);

  result = ledger.recordSettlement(db, 1, 0.105);
  assert.equal(result.settlement.amount, 0.11);
  assert.equal(result.customer.totalSettled, 1700.11);
  assert.equal(result.customer.balance, 731.90);
});

test('Invalid Khata payments leave the ledger untouched', function () {
  var db = structuredClone(sample);
  ['', 'abc', 'Infinity', 0, -1, Infinity, NaN, null, true, [], '0.001'].forEach(function (amount) {
    assert.equal(ledger.recordSettlement(db, 1, amount).ok, false);
  });
  assert.deepEqual(db, sample);
});

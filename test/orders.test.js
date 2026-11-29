var assert = require('assert');
var dates = require('../lib/dates');
var orders = require('../lib/orders');
var store = require('../lib/store');

function runTest(name, fn) {
  fn();
  console.log('PASS: ' + name);
}

// 1. dates.toSortableKey & preserved normalizeDateKey
runTest('dates.toSortableKey normalizes DD/MM/YYYY and YYYY-MM-DD while preserving normalizeDateKey', function () {
  assert.strictEqual(dates.toSortableKey('28/12/2021'), '2021-12-28');
  assert.strictEqual(dates.toSortableKey('2022-03-15'), '2022-03-15');
  assert.strictEqual(dates.normalizeDateKey('2022-03-15'), '15/03/2022');
  assert.strictEqual(dates.getFiscalYear('2022-03-15'), 'FY21-22');
  assert.strictEqual(dates.getFiscalYear('05/04/2022'), 'FY22-23');
});

// 2. DD/MM/YYYY chronological sorting (newest first)
runTest('orders.list sorts DD/MM/YYYY orders chronologically newest first', function () {
  var db = store.read();
  var sorted = orders.list(db, {});
  var ids = sorted.map(function (o) { return o.id; });

  assert.deepStrictEqual(ids, [1008, 1007, 1006, 1005, 1004, 1003, 1002, 1001]);
});

// 3. YYYY-MM-DD input filtering and exact from/to boundaries
runTest('orders.list filters accurately with YYYY-MM-DD from/to boundaries across years', function () {
  var db = store.read();

  // Feb-Mar 2022 must exclude Dec 2021 (#1001) and Jan 2022 (#1002-#1004)
  var febMar = orders.list(db, { from: '2022-02-01', to: '2022-03-31' });
  assert.deepStrictEqual(febMar.map(function (o) { return o.id; }), [1008, 1007, 1006, 1005]);

  // Exact inclusive boundary match on 02/02/2022 (#1005) and 18/02/2022 (#1006)
  var exactRange = orders.list(db, { from: '2022-02-02', to: '2022-02-18' });
  assert.deepStrictEqual(exactRange.map(function (o) { return o.id; }), [1006, 1005]);
});

// 4. Same-date deterministic sorting (order ID descending)
runTest('orders.list uses descending order ID as tie-breaker for identical dates', function () {
  var mockDb = {
    orders: [
      { id: 101, date: '10/03/2022', customer: 'A', status: 'completed' },
      { id: 105, date: '10/03/2022', customer: 'B', status: 'completed' },
      { id: 103, date: '10/03/2022', customer: 'C', status: 'completed' },
      { id: 99, date: '11/03/2022', customer: 'D', status: 'completed' }
    ]
  };

  var sorted = orders.list(mockDb, {});
  assert.deepStrictEqual(sorted.map(function (o) { return o.id; }), [99, 105, 103, 101]);
});

console.log('All orders regression tests passed.');

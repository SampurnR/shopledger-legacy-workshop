// Ticket #3: order sorting, date filtering and Khata settlement amounts.
// Runs on in-memory data only; data/db.json is never written.
var test = require('node:test');
var assert = require('node:assert');
var orders = require('../lib/orders');
var ledger = require('../lib/ledger');

function orderDb() {
  var dates = ['28/12/2021', '05/01/2022', '14/01/2022', '30/01/2022',
    '02/02/2022', '18/02/2022', '04/03/2022', '15/03/2022'];
  return {
    orders: dates.map(function (d, i) { return { id: 1001 + i, date: d }; })
  };
}

function khataDb() {
  return {
    nextSettlementId: 505,
    settlements: [],
    customers: [{ id: 1, name: 'Meera Joshi', openingBalance: 450, totalBilled: 1982.01, totalSettled: 1200 }]
  };
}

function ids(list) {
  return list.map(function (o) { return o.id; });
}

test('orders are listed newest first across months and years', function () {
  assert.deepStrictEqual(ids(orders.list(orderDb())), [1008, 1007, 1006, 1005, 1004, 1003, 1002, 1001]);
});

test('orders on the same date are listed newest id first', function () {
  var db = { orders: [{ id: 1, date: '01/02/2022' }, { id: 2, date: '01/02/2022' }, { id: 3, date: '01/02/2022' }] };
  assert.deepStrictEqual(ids(orders.list(db)), [3, 2, 1]);
});

test('date range from the date picker returns January 2022 only', function () {
  var list = orders.list(orderDb(), { from: '2022-01-01', to: '2022-01-31' });
  assert.deepStrictEqual(ids(list), [1004, 1003, 1002]);
});

test('date range includes both end dates and accepts DD/MM/YYYY', function () {
  var list = orders.list(orderDb(), { from: '28/12/2021', to: '05/01/2022' });
  assert.deepStrictEqual(ids(list), [1002, 1001]);
});

test('a settlement sent as text is added as a number', function () {
  var db = khataDb();
  var result = ledger.recordSettlement(db, 1, '500', 'upi', '');
  assert.strictEqual(result.ok, true);
  assert.strictEqual(result.customer.totalSettled, 1700);
  assert.strictEqual(result.customer.balance, 732.01);
  assert.strictEqual(result.settlement.amount, 500);
});

test('paise are added without floating point drift', function () {
  var db = khataDb();
  db.customers[0].totalSettled = 0.1;
  assert.strictEqual(ledger.recordSettlement(db, 1, '0.2').customer.totalSettled, 0.3);
});

test('invalid amounts are rejected and change nothing', function () {
  ['', '  ', 'abc', '12abc', '0', '-5', '0.001', 'Infinity', 0, -1, null, undefined, true, [5], {}].forEach(function (bad) {
    var db = khataDb();
    var before = JSON.stringify(db);
    var result = ledger.recordSettlement(db, 1, bad);
    assert.strictEqual(result.ok, false, 'accepted ' + JSON.stringify(bad));
    assert.strictEqual(JSON.stringify(db), before);
  });
});

test('a total already stored as text is not joined onto again', function () {
  var db = khataDb();
  db.customers[0].totalSettled = '1200';
  assert.strictEqual(ledger.recordSettlement(db, 1, '500').customer.totalSettled, 1700);
});

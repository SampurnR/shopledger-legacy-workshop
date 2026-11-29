var test = require('node:test');
var assert = require('node:assert/strict');
var dates = require('../lib/dates');
var orders = require('../lib/orders');

var db = {
  orders: [
    { id: 1001, date: '28/12/2021' },
    { id: 1004, date: '30/01/2022' },
    { id: 1007, date: '04/03/2022' },
    { id: 1008, date: '15/03/2022' },
    { id: 1009, date: '2022-03-15' }
  ]
};

function listIds(filters) {
  return orders.list(db, filters).map(function (order) { return order.id; });
}

test('order history sorts newest first across months and years, with newest ID first on the same date', function () {
  assert.deepEqual(listIds(), [1009, 1008, 1007, 1004, 1001]);
});

test('date filters include both endpoints across months and years', function () {
  assert.deepEqual(listIds({ from: '2021-12-28', to: '04/03/2022' }), [1007, 1004, 1001]);
  assert.deepEqual(listIds({ from: '2022-03-15' }), [1009, 1008]);
  assert.deepEqual(listIds({ to: '2022-01-30' }), [1004, 1001]);
});

test('fiscal year keeps the April cutoff for both date formats', function () {
  assert.equal(dates.getFiscalYear('31/03/2022'), 'FY21-22');
  assert.equal(dates.getFiscalYear('2022-04-01'), 'FY22-23');
});

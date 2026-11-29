const test = require('node:test');
const assert = require('node:assert/strict');
const dates = require('../lib/dates');
const orders = require('../lib/orders');

test('date keys validate calendar dates and sort Indian display dates chronologically', function () {
  assert.equal(dates.toDateKey('2026-02-30'), null);
  assert.equal(dates.toDateKey('29/11/2026'), '2026-11-29');
  const db = { orders: [
    { id: 1, date: '02/01/2026' },
    { id: 2, date: '15/12/2025' },
    { id: 3, date: 'bad date' }
  ] };
  assert.deepEqual(orders.list(db, { from: '2026-01-01', to: '2026-01-31' }).map(o => o.id), [1]);
  assert.deepEqual(orders.list(db, {}).map(o => o.id), [1, 2, 3]);
});

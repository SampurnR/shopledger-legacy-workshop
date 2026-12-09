'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const dates = require('../lib/dates');
const orders = require('../lib/orders');

test('date keys accept stored and date-picker formats and reject invalid calendar dates', () => {
  assert.equal(dates.normalizeDateKey('2022-02-05'), '05/02/2022');
  assert.equal(dates.toComparableDateKey('29/02/2020'), '2020-02-29');
  assert.equal(dates.toComparableDateKey('29/02/2021'), '');
});

test('order history keeps search and status filters while sorting calendar dates newest first', () => {
  const db = { orders: [
    { id: 10, date: '31/12/2021', customer: 'Asha', status: 'completed' },
    { id: 11, date: '01/01/2022', customer: 'Mina', status: 'cancelled' },
    { id: 12, date: '02/01/2022', customer: 'Asha', status: 'completed' }
  ] };

  assert.deepEqual(orders.list(db, { status: 'completed', search: 'asha' }).map(o => o.id), [12, 10]);
});

test('from filter excludes dates before the requested calendar date across a year boundary', () => {
  const db = { orders: [
    { id: 2021, date: '31/12/2021' },
    { id: 2022, date: '01/01/2022' },
    { id: 2023, date: '02/01/2022' }
  ] };

  assert.deepEqual(orders.list(db, { from: '2022-01-01' }).map(o => o.id), [2023, 2022]);
});

test('to filter excludes dates after the requested calendar date across a year boundary', () => {
  const db = { orders: [
    { id: 2021, date: '31/12/2021' },
    { id: 2022, date: '01/01/2022' },
    { id: 2023, date: '02/01/2022' }
  ] };

  assert.deepEqual(orders.list(db, { to: '2021-12-31' }).map(o => o.id), [2021]);
});

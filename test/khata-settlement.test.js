'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const ledger = require('../lib/ledger');

function makeDb() {
  return {
    customers: [{ id: 7, name: 'Test Customer', openingBalance: 0, totalBilled: 100, totalSettled: 10 }],
    settlements: [],
    nextSettlementId: 501
  };
}

test('string settlement amounts use numeric arithmetic and are stored as numbers', () => {
  const db = makeDb();
  const result = ledger.recordSettlement(db, 7, '25.50', 'upi', 'test');

  assert.equal(result.ok, true);
  assert.equal(result.customer.totalSettled, 35.5);
  assert.equal(result.customer.balance, 64.5);
  assert.equal(result.settlement.amount, 25.5);
  assert.equal(typeof result.settlement.amount, 'number');
});

test('invalid, nonpositive, and sub-cent amounts do not change the ledger', () => {
  for (const amount of ['not-a-number', '', 0, -1, 0.004, Infinity]) {
    const db = makeDb();
    const result = ledger.recordSettlement(db, 7, amount, 'upi', 'test');

    assert.equal(result.ok, false, String(amount));
    assert.equal(db.customers[0].totalSettled, 10, String(amount));
    assert.equal(db.customers[0].balance, undefined, String(amount));
    assert.deepEqual(db.settlements, [], String(amount));
    assert.equal(db.nextSettlementId, 501, String(amount));
  }
});

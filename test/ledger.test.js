const test = require('node:test');
const assert = require('node:assert/strict');
const ledger = require('../lib/ledger');

function fixture() {
  return { nextSettlementId: 1, settlements: [], customers: [{ id: 1, name: 'Asha', openingBalance: 10, totalBilled: 100, totalSettled: 20, creditLimit: 500 }] };
}

test('settlements accept numeric strings, update balances numerically, and prevent overpayment', function () {
  const db = fixture();
  const result = ledger.recordSettlement(db, 1, '25.50', 'upi', 'part payment');
  assert.equal(result.ok, true);
  assert.equal(result.customer.totalSettled, 45.5);
  assert.equal(result.customer.balance, 64.5);
  assert.equal(result.settlement.amount, 25.5);
  assert.equal(ledger.recordSettlement(db, 1, 64.51).ok, false);
});

test('settlements reject zero, negative, nonnumeric, infinite, and empty amounts without mutation', function () {
  for (const amount of [0, -1, 'abc', Infinity, '', null, 0.004]) {
    const db = fixture();
    assert.equal(ledger.recordSettlement(db, 1, amount).ok, false);
    assert.equal(db.customers[0].totalSettled, 20);
    assert.equal(db.settlements.length, 0);
  }
});

test('settlement amounts round half cents and enforce the outstanding balance to one paisa', function () {
  const halfCent = fixture();
  const roundedUp = ledger.recordSettlement(halfCent, 1, 0.005);
  assert.equal(roundedUp.ok, true);
  assert.equal(roundedUp.settlement.amount, 0.01);

  const roundedDown = fixture();
  const down = ledger.recordSettlement(roundedDown, 1, 0.0049);
  assert.equal(down.ok, false);

  const lowerBoundary = fixture();
  assert.equal(ledger.recordSettlement(lowerBoundary, 1, 1.0049).settlement.amount, 1);
  const upperBoundary = fixture();
  assert.equal(ledger.recordSettlement(upperBoundary, 1, 1.005).settlement.amount, 1.01);

  const below = fixture();
  below.customers[0].totalBilled = 100.01;
  assert.equal(ledger.recordSettlement(below, 1, 90).ok, true);
  const exact = fixture();
  exact.customers[0].totalBilled = 100.01;
  assert.equal(ledger.recordSettlement(exact, 1, 90.01).ok, true);
  const above = fixture();
  above.customers[0].totalBilled = 100.01;
  assert.equal(ledger.recordSettlement(above, 1, 90.02).ok, false);
  assert.equal(above.customers[0].totalSettled, 20);
});

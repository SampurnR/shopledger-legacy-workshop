var test = require('node:test');
var assert = require('node:assert/strict');
var ledger = require('../lib/ledger');

function fixture(totalSettled) {
  return {
    customers: [{
      id: 1, name: 'Meera Joshi', openingBalance: 0, totalBilled: 2432.01, totalSettled: totalSettled
    }],
    settlements: [],
    nextSettlementId: 501
  };
}

test('a browser settlement adds numerically and reduces the balance due', function () {
  var db = fixture(1200);
  var result = ledger.recordSettlement(db, '1', '500');

  assert.equal(result.ok, true);
  assert.equal(result.customer.totalSettled, 1700);
  assert.equal(result.customer.balance, 732.01);
  assert.equal(result.settlement.amount, 500);
  assert.equal(ledger.listCustomers(db)[0].balance, 732.01);
});

test('settlements accept numeric amounts and add to a legacy numeric string total', function () {
  var db = fixture('1200');
  var result = ledger.recordSettlement(db, 1, 0.35);

  assert.equal(result.ok, true);
  assert.equal(result.customer.totalSettled, 1200.35);
  assert.equal(result.customer.balance, 1231.66);
  assert.equal(result.settlement.amount, 0.35);
});

test('invalid settlements leave the account and receipt sequence untouched', function () {
  var db = fixture(1200);
  ['abc', ' ', 0, -5, Infinity, true, [500], 0.001].forEach(function (amount) {
    assert.equal(ledger.recordSettlement(db, 1, amount).ok, false);
    assert.deepEqual(db, fixture(1200));
  });
});

var assert = require('assert');
var ledger = require('../lib/ledger');

var db = {
  customers: [{ id: 1, name: 'Test Customer', openingBalance: 0, totalBilled: 1000, totalSettled: 100 }],
  settlements: [],
  nextSettlementId: 1
};
var result = ledger.recordSettlement(db, 1, '50', 'upi', 'test');

assert.strictEqual(result.ok, true);
assert.strictEqual(db.customers[0].totalSettled, 150);
assert.strictEqual(db.customers[0].balance, 850);
assert.strictEqual(result.settlement.amount, 50);

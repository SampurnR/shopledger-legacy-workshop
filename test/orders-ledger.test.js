const test = require('node:test');
const assert = require('node:assert');

const orders = require('../lib/orders');
const dates = require('../lib/dates');
const ledger = require('../lib/ledger');

function orderDb() {
  return {
    orders: [
      { id: 1, date: '15/03/2022' },
      { id: 2, date: '30/01/2022' },
      { id: 3, date: '28/12/2021' }
    ]
  };
}

function settlementDb() {
  return {
    customers: [{
      id: 1,
      name: 'Meera Joshi',
      openingBalance: 450,
      totalBilled: 1982.01,
      totalSettled: 1200,
      balance: 1232.01
    }],
    settlements: [],
    nextSettlementId: 501
  };
}

function ids(rows) {
  return rows.map((row) => row.id);
}

test('CURRENT BEHAVIOUR: orders.list sorts DD/MM/YYYY dates newest first', () => {
  assert.deepStrictEqual(ids(orders.list(orderDb())), [1, 2, 3]);
});

test('CURRENT BEHAVIOUR: orders.list from=2022-02-01 excludes January and December', () => {
  assert.deepStrictEqual(ids(orders.list(orderDb(), { from: '2022-02-01' })), [1]);
});

test('CURRENT BEHAVIOUR: orders.list to=2022-02-28 excludes March and includes January and December', () => {
  assert.deepStrictEqual(ids(orders.list(orderDb(), { to: '2022-02-28' })), [2, 3]);
});

test('CURRENT BEHAVIOUR: orders.list February date-picker range excludes other months', () => {
  assert.deepStrictEqual(ids(orders.list(orderDb(), {
    from: '2022-02-01',
    to: '2022-02-28'
  })), []);
});

test('CURRENT BEHAVIOUR: normalizeDateKey converts ISO date-picker text to DD/MM/YYYY', () => {
  assert.strictEqual(dates.normalizeDateKey('2022-02-01'), '01/02/2022');
  assert.strictEqual(dates.normalizeDateKey('28/12/2021'), '28/12/2021');
});

test('CURRENT BEHAVIOUR: numeric 500 settlement updates totals arithmetically', () => {
  const db = settlementDb();
  const result = ledger.recordSettlement(db, 1, 500, 'upi', 'Part payment');

  assert.strictEqual(result.ok, true);
  assert.strictEqual(result.customer.totalSettled, 1700);
  assert.strictEqual(result.customer.balance, 732.01);
  assert.strictEqual(result.settlement.amount, 500);
  assert.strictEqual(db.settlements[0], result.settlement);
  assert.strictEqual(db.nextSettlementId, 502);
});

test('CURRENT BEHAVIOUR: string "500" settlement updates totals arithmetically', () => {
  const db = settlementDb();
  const result = ledger.recordSettlement(db, 1, '500', 'upi', 'Part payment');

  assert.strictEqual(result.ok, true);
  assert.strictEqual(result.customer.totalSettled, 1700);
  assert.strictEqual(result.customer.balance, 732.01);
  assert.strictEqual(result.settlement.amount, 500);
  assert.strictEqual(db.settlements.length, 1);
});

test('CURRENT BEHAVIOUR: zero settlement is rejected without mutation', () => {
  const db = settlementDb();
  const result = ledger.recordSettlement(db, 1, 0);

  assert.deepStrictEqual(result, { ok: false, error: 'Settlement amount must be greater than zero' });
  assert.strictEqual(db.customers[0].totalSettled, 1200);
  assert.strictEqual(db.customers[0].balance, 1232.01);
  assert.strictEqual(db.settlements.length, 0);
  assert.strictEqual(db.nextSettlementId, 501);
});

test('CURRENT BEHAVIOUR: negative settlement is rejected without mutation', () => {
  const db = settlementDb();
  const result = ledger.recordSettlement(db, 1, -5);

  assert.deepStrictEqual(result, { ok: false, error: 'Settlement amount must be greater than zero' });
  assert.strictEqual(db.customers[0].totalSettled, 1200);
  assert.strictEqual(db.customers[0].balance, 1232.01);
  assert.strictEqual(db.settlements.length, 0);
  assert.strictEqual(db.nextSettlementId, 501);
});

test('CURRENT BEHAVIOUR: non-numeric string settlement is rejected without mutation', () => {
  const db = settlementDb();
  const result = ledger.recordSettlement(db, 1, 'abc');

  assert.deepStrictEqual(result, { ok: false, error: 'Settlement amount must be greater than zero' });
  assert.strictEqual(db.customers[0].totalSettled, 1200);
  assert.strictEqual(db.customers[0].balance, 1232.01);
  assert.strictEqual(db.settlements.length, 0);
  assert.strictEqual(db.nextSettlementId, 501);
});

test('correct behaviour: order dates are chronological and string settlements are numeric', () => {
  assert.deepStrictEqual(ids(orders.list(orderDb())), [1, 2, 3]);
  assert.deepStrictEqual(ids(orders.list({ orders: [
    { id: 4, date: '15/03/2022' },
    { id: 5, date: '15/03/2022' }
  ] })), [5, 4]);
  assert.deepStrictEqual(ids(orders.list(orderDb(), { from: '2022-02-01' })), [1]);
  assert.deepStrictEqual(ids(orders.list(orderDb(), { to: '2022-02-28' })), [2, 3]);
  assert.deepStrictEqual(ids(orders.list(orderDb(), {
    from: '2022-02-01',
    to: '2022-02-28'
  })), []);

  const db = settlementDb();
  const result = ledger.recordSettlement(db, 1, '500');
  assert.strictEqual(result.ok, true);
  assert.strictEqual(result.customer.totalSettled, 1700);
  assert.strictEqual(result.customer.balance, 732.01);

  const persistedStringDb = settlementDb();
  persistedStringDb.customers[0].totalSettled = '1200';
  const persistedResult = ledger.recordSettlement(persistedStringDb, 1, '500');
  assert.strictEqual(persistedResult.customer.totalSettled, 1700);
  assert.strictEqual(persistedResult.customer.balance, 732.01);

  const fractionalDb = settlementDb();
  ledger.recordSettlement(fractionalDb, 1, '0.004');
  ledger.recordSettlement(fractionalDb, 1, '0.004');
  ledger.recordSettlement(fractionalDb, 1, '0.004');
  assert.ok(Math.abs(fractionalDb.customers[0].totalSettled - 1200.012) < 1e-9);
  assert.strictEqual(fractionalDb.customers[0].balance, 1232);

  const invalidDb = settlementDb();
  const invalid = ledger.recordSettlement(invalidDb, 1, 'abc');
  assert.strictEqual(invalid.ok, false);
  assert.strictEqual(invalidDb.customers[0].balance, 1232.01);
});

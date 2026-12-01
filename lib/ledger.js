var dates = require('./dates');

function round2(n) {
  return Math.round((Number(n) + 1e-9) * 100) / 100;
}

function toPaise(n) {
  var num = Number(n || 0);
  if (!isFinite(num)) return 0;
  return Math.round((num + (num >= 0 ? 1e-9 : -1e-9)) * 100);
}

function fromPaise(p) {
  return Math.round(p) / 100;
}

function computeBalance(c) {
  return fromPaise(toPaise(c.openingBalance) + toPaise(c.totalBilled) - toPaise(c.totalSettled));
}

function findCustomer(db, id) {
  if (!id || !db.customers) return null;
  for (var i = 0; i < db.customers.length; i++) {
    if (db.customers[i].id == id) return db.customers[i];
  }
  return null;
}

exports.findCustomer = findCustomer;

function creditLimitPaise(c) {
  return toPaise(c.creditLimit === null || c.creditLimit === undefined ? 5000 : c.creditLimit);
}

exports.listCustomers = function (db) {
  return (db.customers || []).map(function (c) {
    return {
      id: c.id,
      name: c.name,
      phone: c.phone,
      type: c.type || 'Retail',
      gstin: c.gstin || '',
      creditLimit: fromPaise(creditLimitPaise(c)),
      openingBalance: Number(c.openingBalance || 0),
      totalBilled: Number(c.totalBilled || 0),
      totalSettled: Number(c.totalSettled || 0),
      balance: computeBalance(c)
    };
  });
};

// Called when an order is placed with paymentMode === 'khata'
exports.chargeOrderToKhata = function (db, customerId, orderTotal) {
  var c = findCustomer(db, customerId);
  if (!c) return { ok: false, error: 'Customer account not found for Khata billing' };

  var currentBalancePaise = toPaise(c.openingBalance) + toPaise(c.totalBilled) - toPaise(c.totalSettled);
  var orderPaise = toPaise(orderTotal);
  var projectedPaise = currentBalancePaise + orderPaise;
  var limitPaise = creditLimitPaise(c);

  if (projectedPaise > limitPaise) {
    return {
      ok: false,
      error: 'Khata credit limit exceeded for ' + c.name + ' (Limit: ₹' + fromPaise(limitPaise).toFixed(2) + ', Projected: ₹' + fromPaise(projectedPaise).toFixed(2) + ')'
    };
  }

  c.totalBilled = fromPaise(toPaise(c.totalBilled) + orderPaise);
  c.balance = computeBalance(c);
  return { ok: true, customer: c };
};

exports.reverseOrderDebit = function (db, customerId, orderTotal) {
  var c = findCustomer(db, customerId);
  if (!c) return;
  c.totalBilled = fromPaise(Math.max(0, toPaise(c.totalBilled) - toPaise(orderTotal)));
  c.balance = computeBalance(c);
};

exports.findSettlementByIdempotencyKey = function (db, key) {
  if (!key || !db.settlements) return null;
  for (var i = 0; i < db.settlements.length; i++) {
    if (db.settlements[i].idempotencyKey === key) return db.settlements[i];
  }
  return null;
};

// Records a customer payment settling their outstanding Khata balance
exports.recordSettlement = function (db, customerId, amount, mode, note, idempotencyKey) {
  var c = findCustomer(db, customerId);
  if (!c) return { ok: false, error: 'Customer not found' };

  if (amount === null || amount === undefined || typeof amount === 'boolean') {
    return { ok: false, error: 'Settlement amount must be greater than zero' };
  }
  var trimmed = typeof amount === 'string' ? amount.trim() : amount;
  if (trimmed === '') {
    return { ok: false, error: 'Settlement amount must be greater than zero' };
  }
  var parsed = Number(trimmed);
  if (!isFinite(parsed) || parsed <= 0) {
    return { ok: false, error: 'Settlement amount must be greater than zero' };
  }

  var settledPaise = toPaise(parsed);
  if (settledPaise <= 0) {
    return { ok: false, error: 'Settlement amount must be at least ₹0.01' };
  }

  var currentBalancePaise = toPaise(c.openingBalance) + toPaise(c.totalBilled) - toPaise(c.totalSettled);
  if (settledPaise > currentBalancePaise) {
    return {
      ok: false,
      error: 'Settlement amount (₹' + fromPaise(settledPaise).toFixed(2) +
        ') exceeds outstanding Khata balance (₹' + fromPaise(Math.max(0, currentBalancePaise)).toFixed(2) + ')'
    };
  }

  // Update customer ledger totals using exact integer paise arithmetic
  c.totalSettled = fromPaise(toPaise(c.totalSettled) + settledPaise);
  c.balance = computeBalance(c);

  var settledAmount = fromPaise(settledPaise);
  var entry = {
    id: db.nextSettlementId++,
    customerId: c.id,
    customerName: c.name,
    date: dates.today(),
    amount: settledAmount,
    mode: mode || 'upi',
    note: note || 'Khata settlement'
  };
  if (idempotencyKey) {
    entry.idempotencyKey = idempotencyKey;
  }

  if (!db.settlements) db.settlements = [];
  db.settlements.unshift(entry);

  return {
    ok: true,
    settlement: entry,
    customer: c
  };
};

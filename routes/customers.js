var express = require('express');
var store = require('../lib/store');
var ledger = require('../lib/ledger');
var transaction = require('./transaction');

var router = express.Router();

router.get('/customers', function (req, res) {
  var db = store.read();
  res.json({
    customers: ledger.listCustomers(db),
    settlements: (db.settlements || []).slice(0, 25)
  });
});

router.post('/customers/:id/settle', function (req, res, next) {
  return transaction(req, res, next, 'settlement:' + req.params.id, function (db, body, key) {
    if (key) {
      var existing = ledger.findSettlementByIdempotencyKey(db, key);
      if (existing) {
        var cust = ledger.findCustomer(db, existing.customerId);
        return { status: 200, data: { ok: true, settlement: existing, customer: cust, duplicate: true }, unchanged: true };
      }
    }

    var result = ledger.recordSettlement(
      db,
      req.params.id,
      body.amount,
      body.mode || 'upi',
      body.note || '',
      key || undefined
    );

    if (!result.ok) {
      return { status: 400, data: { error: result.error } };
    }

    store.appendAudit(
      db,
      'KHATA_SETTLEMENT',
      result.customer.name + ' settled ₹' + result.settlement.amount.toFixed(2) + ' via ' + (body.mode || 'upi').toUpperCase()
    );
    return { status: 201, data: result };
  });
});

module.exports = router;

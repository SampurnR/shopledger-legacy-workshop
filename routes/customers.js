var express = require('express');
var store = require('../lib/store');
var ledger = require('../lib/ledger');

var router = express.Router();

router.get('/customers', function (req, res) {
  var db = store.read();
  res.json({
    customers: ledger.listCustomers(db),
    settlements: (db.settlements || []).slice(0, 25)
  });
});

router.post('/customers/:id/settle', function (req, res) {
  var db = store.read();
  var body = req.body || {};
  var rawKey = req.get('Idempotency-Key') || body.idempotencyKey || '';
  var key = rawKey ? String(rawKey).trim() : '';

  if (key) {
    var existing = ledger.findSettlementByIdempotencyKey(db, key);
    if (existing) {
      var cust = ledger.findCustomer(db, existing.customerId);
      return res.status(200).json({ ok: true, settlement: existing, customer: cust, duplicate: true });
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
    return res.status(400).json({ error: result.error });
  }

  store.appendAudit(
    db,
    'KHATA_SETTLEMENT',
    result.customer.name + ' settled ₹' + result.settlement.amount.toFixed(2) + ' via ' + (body.mode || 'upi').toUpperCase()
  );
  store.write(db);

  res.status(201).json(result);
});

module.exports = router;

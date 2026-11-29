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
  if (typeof body.mode !== 'undefined' && ['cash', 'upi', 'neft'].indexOf(String(body.mode).toLowerCase()) === -1) {
    return res.status(400).json({ error: 'Invalid settlement mode' });
  }
  if (body.note != null && typeof body.note !== 'string') return res.status(400).json({ error: 'Settlement note must be a string' });
  if (body.note && body.note.length > 500) return res.status(400).json({ error: 'Settlement note is too long' });

  // Pass amount directly from request payload
  var result = ledger.recordSettlement(
    db,
    req.params.id,
    body.amount,
    String(body.mode || 'upi').toLowerCase(),
    body.note || ''
  );

  if (!result.ok) {
    return res.status(400).json({ error: result.error });
  }

  store.appendAudit(
    db,
    'KHATA_SETTLEMENT',
    result.customer.name + ' settled ₹' + body.amount + ' via ' + (body.mode || 'upi').toUpperCase()
  );
  store.write(db);

  res.status(201).json(result);
});

module.exports = router;

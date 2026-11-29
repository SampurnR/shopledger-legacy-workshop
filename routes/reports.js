var express = require('express');
var config = require('../config');
var store = require('../lib/store');
var reports = require('../lib/reports');
var pricing = require('../lib/pricing');
var coupons = require('../lib/coupons');
var tax = require('../lib/tax');

var router = express.Router();

router.get('/reports/dashboard', function (req, res) {
  var db = store.read();
  res.json({
    shop: config.shop,
    summary: reports.getDashboardSummary(db),
    recentAudit: (db.auditLog || []).slice(0, 12)
  });
});

router.get('/reports/gst-reconciliation', function (req, res) {
  var db = store.read();
  res.json(reports.getGstReconciliation(db));
});

// Cart live preview calculation for the POS drawer
router.post('/pricing/preview', function (req, res) {
  var db = store.read();
  var body = req.body || {};
  var rawItems = body.items || [];
  if (!Array.isArray(rawItems) || rawItems.length > 100) return res.status(400).json({ error: 'Items must be an array with at most 100 lines' });
  var resolved = [];

  for (var i = 0; i < rawItems.length; i++) {
    var rawItem = rawItems[i] || {};
    var p = null;
    for (var j = 0; j < db.products.length; j++) {
      if (db.products[j].id == rawItem.id) {
        p = db.products[j];
        break;
      }
    }
    var qty = typeof rawItem.qty === 'number' ? rawItem.qty : (typeof rawItem.qty === 'string' && rawItem.qty.trim() ? Number(rawItem.qty) : NaN);
    if (!p) return res.status(400).json({ error: 'Unknown product ID ' + rawItem.id });
    if (!Number.isSafeInteger(qty) || qty < 1) return res.status(400).json({ error: 'Quantity must be a positive whole number' });
    if (p && qty > 0) {
      resolved.push({
        id: p.id,
        name: p.name,
        hsn: p.hsn,
        gstRate: tax.getRateForItem(p),
        price: p.price,
        qty: qty
      });
    }
  }

  var sub = pricing.subtotal(resolved);
  var code = coupons.normalizeCode(body.coupon);
  var couponStatus = coupons.validate(code, sub);
  var totals = pricing.computeTotals(resolved, couponStatus.valid ? code : '');

  res.json({
    totals: totals,
    couponStatus: couponStatus
  });
});

router.get('/admin/export', function (req, res) {
  if (!config.adminKey || req.query.key !== config.adminKey) return res.sendStatus(403);
  res.json(store.read());
});

module.exports = router;

var express = require('express');
var store = require('../lib/store');
var inventory = require('../lib/inventory');
var pricing = require('../lib/pricing');
var coupons = require('../lib/coupons');
var orders = require('../lib/orders');
var ledger = require('../lib/ledger');
var transaction = require('./transaction');

var router = express.Router();

function reject(status, error) {
  return { status: status, data: { error: error } };
}

router.get('/orders', function (req, res) {
  var db = store.read();
  var filters = {
    status: req.query.status || 'all',
    search: req.query.search || '',
    from: req.query.from || '',
    to: req.query.to || ''
  };
  res.json(orders.list(db, filters));
});

router.get('/orders/:id', function (req, res) {
  var db = store.read();
  var o = orders.get(db, req.params.id);
  if (!o) return res.status(404).json({ error: 'Order not found' });
  res.json(o);
});

router.post('/orders', function (req, res, next) {
  return transaction(req, res, next, 'checkout', function (db, body, key) {
    var status = body.status === undefined || body.status === '' ? 'completed' : String(body.status).trim().toLowerCase();
    if (orders.ALLOWED_INITIAL_STATUSES.indexOf(status) === -1) {
      return reject(400, 'Initial order status must be completed or pending');
    }

    var paymentMode = String(body.paymentMode || 'cash').trim().toLowerCase();
    if (['cash', 'upi', 'khata'].indexOf(paymentMode) === -1) {
      return reject(400, 'Invalid payment mode: ' + body.paymentMode);
    }

    var cart = pricing.resolveItems(db.products, body.items, true);
    if (cart.error) return reject(400, cart.error);
    var items = cart.items;

    var stock = inventory.check(db.products, items);
    if (!stock.ok) return reject(409, stock.msg);

    var sub = pricing.subtotal(items);
    var rawCoupon = coupons.normalizeCode(body.coupon);
    if (rawCoupon) {
      var checkCoupon = coupons.validate(rawCoupon, sub);
      if (!checkCoupon.valid) return reject(400, checkCoupon.error);
    }

    var totals = pricing.computeTotals(items, rawCoupon);
    var customerName = String(body.customer || '').trim() || 'Walk-in';
    var customerId = body.customerId ? Number(body.customerId) : null;

    if (customerId) {
      var custObj = ledger.findCustomer(db, customerId);
      if (!custObj) return reject(400, 'Customer account not found');
      customerName = custObj.name;
    }

    if (paymentMode === 'khata') {
      if (!customerId) {
        return reject(400, 'Select a registered Khata customer account for credit billing');
      }
      var khataRes = ledger.chargeOrderToKhata(db, customerId, totals.total);
      if (!khataRes.ok) return reject(409, khataRes.error);
    }

    inventory.reserve(db.products, items);

    var order = orders.add(db, {
      customer: customerName,
      customerId: customerId,
      paymentMode: paymentMode,
      status: status,
      items: items,
      coupon: rawCoupon,
      subtotal: totals.subtotal,
      discount: totals.discount,
      tax: totals.tax,
      total: totals.total,
      pricingSnapshot: totals,
      idempotencyKey: key || undefined
    });

    store.appendAudit(db, 'ORDER_CREATED', 'Order #' + order.id + ' (' + customerName + ') ₹' + order.total.toFixed(2));
    return { status: 201, data: order };
  });
});

router.post('/orders/:id/dispatch', function (req, res, next) {
  return transaction(req, res, next, null, function (db) {
    var result = orders.dispatch(db, req.params.id);
    if (!result.ok) return reject(result.status, result.error);
    if (result.changed) {
      store.appendAudit(db, 'ORDER_DISPATCHED', 'Order #' + result.order.id + ' dispatched');
    }
    return { status: 200, data: result.order, unchanged: !result.changed };
  });
});

router.post('/orders/:id/cancel', function (req, res, next) {
  return transaction(req, res, next, null, function (db, body) {
    var reason = (body && body.reason) ? body.reason : 'Cancelled from order desk';
    var result = orders.cancel(db, req.params.id, reason);
    if (!result.ok) return reject(400, result.error);
    store.appendAudit(db, 'ORDER_CANCELLED', 'Order #' + result.order.id + ' cancelled');
    return { status: 200, data: result.order };
  });
});

module.exports = router;

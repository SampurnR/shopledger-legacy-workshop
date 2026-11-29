var express = require('express');
var store = require('../lib/store');
var inventory = require('../lib/inventory');
var pricing = require('../lib/pricing');
var coupons = require('../lib/coupons');
var orders = require('../lib/orders');
var ledger = require('../lib/ledger');
var dates = require('../lib/dates');
var tax = require('../lib/tax');

var router = express.Router();

router.get('/orders', function (req, res) {
  var db = store.read();
  var filters = {
    status: typeof req.query.status === 'string' ? req.query.status : 'all',
    search: typeof req.query.search === 'string' ? req.query.search : '',
    from: typeof req.query.from === 'string' ? req.query.from : '',
    to: typeof req.query.to === 'string' ? req.query.to : ''
  };
  if ((filters.from && !dates.toDateKey(filters.from)) || (filters.to && !dates.toDateKey(filters.to))) {
    return res.status(400).json({ error: 'Dates must be valid YYYY-MM-DD dates' });
  }
  if (filters.from && filters.to && dates.toDateKey(filters.from) > dates.toDateKey(filters.to)) {
    return res.status(400).json({ error: 'From date must not be after to date' });
  }
  res.json(orders.list(db, filters));
});

router.get('/orders/:id', function (req, res) {
  var db = store.read();
  var o = orders.get(db, req.params.id);
  if (!o) return res.status(404).json({ error: 'Order not found' });
  res.json(o);
});

router.post('/orders', function (req, res) {
  var db = store.read();
  var body = req.body || {};
  var items = [];

  if (!Array.isArray(body.items) || !body.items.length || body.items.length > 100) {
    return res.status(400).json({ error: 'Pick at least one item to place an order' });
  }

  for (var i = 0; i < body.items.length; i++) {
    var requested = body.items[i] || {};
    var p = inventory.find(db.products, requested.id);
    if (!p) {
      return res.status(400).json({ error: 'Unknown product ID ' + requested.id });
    }
    var q = typeof requested.qty === 'number' ? requested.qty : (typeof requested.qty === 'string' && requested.qty.trim() !== '' ? Number(requested.qty) : NaN);
    if (!Number.isSafeInteger(q) || q < 1) return res.status(400).json({ error: 'Quantity must be a positive whole number' });
    var price = Number(p.price);
    if (!Number.isFinite(price) || price < 0 || !Number.isFinite(price * q)) return res.status(500).json({ error: 'Product pricing data is invalid' });

    // Note: hsn is stored on line items; tax slab is resolved via lib/tax.js
    items.push({
      id: p.id,
      sku: p.sku,
      name: p.name,
      hsn: p.hsn,
      gstRate: tax.getRateForItem(p),
      price: price,
      qty: q
    });
  }

  var stock = inventory.check(db.products, items);
  if (!stock.ok) {
    return res.status(409).json({ error: stock.msg });
  }

  var sub = pricing.subtotal(items);
  var rawCoupon = coupons.normalizeCode(body.coupon);
  if (rawCoupon) {
    var checkCoupon = coupons.validate(rawCoupon, sub);
    if (!checkCoupon.valid) {
      return res.status(400).json({ error: checkCoupon.error });
    }
  }

  var totals = pricing.computeTotals(items, rawCoupon);
  if (body.paymentMode != null && typeof body.paymentMode !== 'string') return res.status(400).json({ error: 'Payment mode must be a string' });
  var paymentMode = (body.paymentMode || 'cash').toLowerCase();
  if (['cash', 'upi', 'khata'].indexOf(paymentMode) === -1) return res.status(400).json({ error: 'Invalid payment mode' });
  var status = body.status || 'completed';
  if (['completed', 'pending'].indexOf(status) === -1) return res.status(400).json({ error: 'Invalid order status' });
  if (body.customer != null && typeof body.customer !== 'string') return res.status(400).json({ error: 'Customer name must be a string' });
  if (body.customer && body.customer.length > 120) return res.status(400).json({ error: 'Customer name is too long' });
  if (body.coupon != null && String(body.coupon).length > 64) return res.status(400).json({ error: 'Coupon code is too long' });
  var customerName = (body.customer || '').trim() || 'Walk-in';
  var customerId = null;
  if (body.customerId !== undefined && body.customerId !== null) {
    if ((typeof body.customerId !== 'number' && typeof body.customerId !== 'string') ||
        (typeof body.customerId === 'string' && !/^\d+$/.test(body.customerId)) ||
        !Number.isSafeInteger(Number(body.customerId)) || Number(body.customerId) < 1) {
      return res.status(400).json({ error: 'Invalid customer ID' });
    }
    customerId = Number(body.customerId);
    if (!ledger.findCustomer(db, customerId)) return res.status(400).json({ error: 'Customer not found' });
  }

  if (customerId) {
    var custObj = ledger.findCustomer(db, customerId);
    if (custObj) {
      customerName = custObj.name;
    }
  }
  if (paymentMode === 'khata' && !ledger.findCustomer(db, customerId)) {
    return res.status(400).json({ error: 'Select a registered Khata customer account for credit billing' });
  }

  if (paymentMode === 'khata') {
    if (!customerId) {
      return res.status(400).json({ error: 'Select a registered Khata customer account for credit billing' });
    }
    var khataRes = ledger.chargeOrderToKhata(db, customerId, totals.total);
    if (!khataRes.ok) {
      return res.status(409).json({ error: khataRes.error });
    }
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
    total: totals.total
  });

  store.appendAudit(db, 'ORDER_CREATED', 'Order #' + order.id + ' (' + customerName + ') ₹' + order.total.toFixed(2));
  store.write(db);

  res.status(201).json(order);
});

router.post('/orders/:id/cancel', function (req, res) {
  var db = store.read();
  var reason = req.body && req.body.reason;
  if (reason != null && typeof reason !== 'string') return res.status(400).json({ error: 'Cancellation reason must be a string' });
  if (reason && reason.length > 500) return res.status(400).json({ error: 'Cancellation reason is too long' });
  reason = reason || 'Cancelled from order desk';
  var result = orders.cancel(db, req.params.id, reason);

  if (!result.ok) {
    return res.status(400).json({ error: result.error });
  }

  store.appendAudit(db, 'ORDER_CANCELLED', 'Order #' + result.order.id + ' cancelled');
  store.write(db);

  res.json(result.order);
});

module.exports = router;

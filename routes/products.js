var express = require('express');
var store = require('../lib/store');
var inventory = require('../lib/inventory');
var tax = require('../lib/tax');
var coupons = require('../lib/coupons');

var router = express.Router();

function buildProductsList(db, category, search) {
  var catFilter = category && category !== 'all' ? category.toLowerCase() : '';
  var q = (search || '').toLowerCase().trim();

  var list = (db.products || []).map(function (p) {
    var wholesaleReserved = Number(p.reserved || 0);
    var cartReserved = inventory.getCartReserved(db, p.id);
    var totalReserved = wholesaleReserved + cartReserved;
    var sellable = inventory.getSellableStock(p, db);
    return {
      id: p.id,
      sku: p.sku || ('SKU-' + p.id),
      name: p.name,
      category: p.category || 'General',
      unit: p.unit || 'unit',
      hsn: p.hsn || '',
      gstPercent: tax.getSlabPercent(p),
      price: p.price,
      stock: p.stock,
      reserved: wholesaleReserved,
      cartReserved: cartReserved,
      totalReserved: totalReserved,
      sellable: sellable,
      remainingLabel: inventory.formatRemainingMessage(sellable, totalReserved > 0),
      reorderLevel: p.reorderLevel || 10
    };
  });

  if (catFilter) {
    list = list.filter(function (p) {
      return p.category.toLowerCase() === catFilter;
    });
  }

  if (q) {
    list = list.filter(function (p) {
      return p.name.toLowerCase().indexOf(q) !== -1 ||
        p.sku.toLowerCase().indexOf(q) !== -1 ||
        p.hsn.indexOf(q) !== -1;
    });
  }

  return list;
}

router.get('/products', function (req, res) {
  var db = store.read();
  if (inventory.pruneExpiredCarts(db)) {
    store.write(db);
  }
  res.json(buildProductsList(db, req.query.category, req.query.search));
});

router.get('/cart/:cartId', function (req, res) {
  var db = store.read();
  if (inventory.pruneExpiredCarts(db)) {
    store.write(db);
  }
  res.json({
    cartId: req.params.cartId,
    items: inventory.getCartItems(db, req.params.cartId),
    products: buildProductsList(db)
  });
});

router.post('/cart/item', function (req, res) {
  var db = store.read();
  var body = req.body || {};
  var cartId = body.cartId ? String(body.cartId).trim() : '';
  var productId = body.productId != null ? body.productId : body.id;

  var result = inventory.setCartItem(db, cartId, productId, body.qty);
  if (!result.ok) {
    return res.status(result.status || 400).json({
      error: result.error,
      available: result.available,
      products: buildProductsList(db)
    });
  }

  store.write(db);
  res.json({
    ok: true,
    cartId: cartId,
    qty: result.qty,
    sellable: result.sellable,
    items: inventory.getCartItems(db, cartId),
    products: buildProductsList(db)
  });
});

router.delete('/cart/:cartId/items/:productId', function (req, res) {
  var db = store.read();
  var result = inventory.setCartItem(db, req.params.cartId, req.params.productId, 0);
  if (!result.ok) {
    return res.status(result.status || 400).json({ error: result.error });
  }
  store.write(db);
  res.json({
    ok: true,
    cartId: req.params.cartId,
    items: inventory.getCartItems(db, req.params.cartId),
    products: buildProductsList(db)
  });
});

router.delete('/cart/:cartId', function (req, res) {
  var db = store.read();
  inventory.clearCart(db, req.params.cartId);
  store.write(db);
  res.json({
    ok: true,
    cartId: req.params.cartId,
    items: [],
    products: buildProductsList(db)
  });
});

router.post('/cart/clear', function (req, res) {
  var db = store.read();
  var cartId = req.body && req.body.cartId ? String(req.body.cartId).trim() : '';
  if (cartId) {
    inventory.clearCart(db, cartId);
    store.write(db);
  }
  res.json({
    ok: true,
    cartId: cartId,
    items: [],
    products: buildProductsList(db)
  });
});

router.get('/coupons', function (req, res) {
  res.json(coupons.listActive());
});

module.exports = router;

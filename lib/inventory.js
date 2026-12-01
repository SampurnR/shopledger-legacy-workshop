var config = require('../config');

var DEFAULT_CART_TTL_MS = 30 * 60 * 1000; // 30 minutes for abandoned carts

function getCartTtlMs(ttlMs) {
  if (typeof ttlMs === 'number' && isFinite(ttlMs) && ttlMs > 0) return ttlMs;
  var envTtl = Number(process.env.SHOPLEDGER_CART_TTL_MS);
  if (isFinite(envTtl) && envTtl > 0) return envTtl;
  return DEFAULT_CART_TTL_MS;
}

function find(products, id) {
  for (var i = 0; i < products.length; i++) {
    if (products[i].id == id) return products[i];
  }
  return null;
}

exports.find = find;

function pruneExpiredCarts(db, nowMs, ttlMs) {
  if (!db || !db.cartReservations || typeof db.cartReservations !== 'object') return false;
  var now = typeof nowMs === 'number' && isFinite(nowMs) ? nowMs : Date.now();
  var ttl = getCartTtlMs(ttlMs);
  var keys = Object.keys(db.cartReservations);
  var changed = false;

  for (var i = 0; i < keys.length; i++) {
    var cid = keys[i];
    var cart = db.cartReservations[cid];
    var itemKeys = cart && cart.items ? Object.keys(cart.items) : [];
    var expired = !cart || !cart.updatedAt || (now - Number(cart.updatedAt)) >= ttl;
    if (expired || itemKeys.length === 0) {
      delete db.cartReservations[cid];
      changed = true;
    }
  }
  return changed;
}

exports.pruneExpiredCarts = pruneExpiredCarts;

function getCartReserved(db, productId, excludeCartId, nowMs, ttlMs) {
  if (!db || !db.cartReservations || typeof db.cartReservations !== 'object') return 0;
  var now = typeof nowMs === 'number' && isFinite(nowMs) ? nowMs : Date.now();
  var ttl = getCartTtlMs(ttlMs);
  var key = String(productId);
  var sum = 0;
  var cartIds = Object.keys(db.cartReservations);

  for (var i = 0; i < cartIds.length; i++) {
    var cid = cartIds[i];
    if (excludeCartId && cid === String(excludeCartId)) continue;
    var cart = db.cartReservations[cid];
    if (!cart || !cart.items) continue;
    if (!cart.updatedAt || (now - Number(cart.updatedAt)) >= ttl) continue;
    var q = Number(cart.items[key] || 0);
    if (isFinite(q) && q > 0) {
      sum += q;
    }
  }
  return sum;
}

exports.getCartReserved = getCartReserved;

// Sellable stock = physical stock minus wholesale quote holds and active cart reservations
function getSellableStock(product, db, excludeCartId, nowMs, ttlMs) {
  if (!product) return 0;
  var wholesaleReserved = Number(product.reserved || 0);
  var cartReserved = db ? getCartReserved(db, product.id, excludeCartId, nowMs, ttlMs) : 0;
  return Math.max(0, Number(product.stock || 0) - wholesaleReserved - cartReserved);
}

exports.getSellableStock = getSellableStock;

function formatRemainingMessage(sellable, hasReserved) {
  var count = Math.max(0, Number(sellable || 0));
  if (count <= 0) return 'Out of stock';
  if (count <= 2) return 'Only ' + count + (count === 1 ? ' item left' : ' items left');
  if (hasReserved) return count + ' items remaining';
  return count + ' items available';
}

exports.formatRemainingMessage = formatRemainingMessage;

exports.getCartItems = function (db, cartId, nowMs, ttlMs) {
  if (!db || !cartId) return [];
  pruneExpiredCarts(db, nowMs, ttlMs);
  var cart = db.cartReservations && db.cartReservations[String(cartId)];
  if (!cart || !cart.items) return [];

  var list = [];
  var ids = Object.keys(cart.items);
  for (var i = 0; i < ids.length; i++) {
    var q = Number(cart.items[ids[i]] || 0);
    if (q > 0) {
      var p = find(db.products || [], ids[i]);
      if (p) {
        list.push({ id: p.id, qty: q });
      }
    }
  }
  return list;
};

exports.setCartItem = function (db, cartId, productId, qty, nowMs, ttlMs) {
  var cleanCartId = cartId ? String(cartId).trim() : '';
  if (!cleanCartId) {
    return { ok: false, status: 400, error: 'cartId is required' };
  }
  if (!db.cartReservations || typeof db.cartReservations !== 'object') {
    db.cartReservations = {};
  }

  var now = typeof nowMs === 'number' && isFinite(nowMs) ? nowMs : Date.now();
  pruneExpiredCarts(db, now, ttlMs);

  var p = find(db.products || [], productId);
  if (!p) {
    return { ok: false, status: 404, error: 'Unknown product ' + productId };
  }

  var q = Number(qty);
  if (qty === null || qty === undefined || qty === '' || typeof qty === 'boolean' || !isFinite(q) || Math.floor(q) !== q || q < 0) {
    return { ok: false, status: 400, error: 'Quantity must be a non-negative whole number' };
  }

  var prodKey = String(p.id);
  var existingCart = db.cartReservations[cleanCartId];

  if (q === 0) {
    if (existingCart && existingCart.items) {
      delete existingCart.items[prodKey];
      if (Object.keys(existingCart.items).length === 0) {
        delete db.cartReservations[cleanCartId];
      } else {
        existingCart.updatedAt = now;
      }
    }
    return {
      ok: true,
      qty: 0,
      sellable: getSellableStock(p, db, null, now)
    };
  }

  // Max allowed for this cart excludes this cart's own prior hold so updating 2 -> 5 does not double-count
  var availableForCart = getSellableStock(p, db, cleanCartId, now);
  if (q > availableForCart) {
    return {
      ok: false,
      status: 409,
      error: p.name + ' has only ' + availableForCart + ' sellable available',
      available: availableForCart
    };
  }

  if (!existingCart || !existingCart.items) {
    existingCart = { items: {}, updatedAt: now };
    db.cartReservations[cleanCartId] = existingCart;
  }
  existingCart.items[prodKey] = q;
  existingCart.updatedAt = now;

  return {
    ok: true,
    qty: q,
    sellable: getSellableStock(p, db, null, now)
  };
};

exports.clearCart = function (db, cartId) {
  if (!db || !db.cartReservations || !cartId) return false;
  var key = String(cartId).trim();
  if (!db.cartReservations[key]) return false;
  delete db.cartReservations[key];
  return true;
};

exports.consumeCartReservation = function (db, cartId, items) {
  if (!db || !db.cartReservations || !cartId) return;
  var key = String(cartId).trim();
  var cart = db.cartReservations[key];
  if (!cart || !cart.items) return;

  for (var i = 0; i < (items || []).length; i++) {
    var item = items[i] || {};
    var itemId = item.id != null ? item.id : item.productId;
    var p = find(db.products || [], itemId);
    if (!p) continue;
    var prodKey = String(p.id);
    var cur = Number(cart.items[prodKey] || 0);
    var next = cur - Number(item.qty || 0);
    if (next <= 0) {
      delete cart.items[prodKey];
    } else {
      cart.items[prodKey] = next;
    }
  }

  if (Object.keys(cart.items).length === 0) {
    delete db.cartReservations[key];
  }
};

// returns {ok: true} or {ok: false, msg: '...'}
exports.check = function (products, items, db, excludeCartId, nowMs) {
  if (!Array.isArray(items) || !items.length) {
    return { ok: false, msg: 'At least one item is required' };
  }
  if (db) {
    pruneExpiredCarts(db, nowMs);
  }

  var requestedById = {};
  var productById = {};
  var orderIds = [];

  for (var i = 0; i < items.length; i++) {
    var item = items[i] || {};
    var itemId = item.id != null ? item.id : item.productId;
    var qty = Number(item.qty);
    if (!isFinite(qty) || Math.floor(qty) !== qty || qty < 1) {
      return { ok: false, msg: 'Invalid quantity for product ' + itemId };
    }

    var p = find(products, itemId);
    if (!p) return { ok: false, msg: 'Unknown product ' + itemId };

    if (!productById[p.id]) {
      productById[p.id] = p;
      requestedById[p.id] = 0;
      orderIds.push(p.id);
    }
    requestedById[p.id] += qty;
  }

  for (var j = 0; j < orderIds.length; j++) {
    var id = orderIds[j];
    var prod = productById[id];
    var sellable = getSellableStock(prod, db, excludeCartId, nowMs);
    if (requestedById[id] > sellable) {
      return {
        ok: false,
        msg: prod.name + ' is out of stock (' + sellable + ' sellable available)'
      };
    }
  }
  return { ok: true };
};

// Deducts committed order quantities from physical stock
exports.reserve = function (products, items) {
  for (var i = 0; i < (items || []).length; i++) {
    var item = items[i] || {};
    var itemId = item.id != null ? item.id : item.productId;
    var qty = Number(item.qty);
    if (!isFinite(qty) || qty <= 0) continue;
    var p = find(products, itemId);
    if (p) {
      var minStock = Math.max(0, Number(p.reserved || 0));
      p.stock = Math.max(minStock, Number(p.stock || 0) - qty);
    }
  }
};

// Restores deducted order quantities back to physical stock on cancellation
exports.restore = function (products, items) {
  for (var i = 0; i < (items || []).length; i++) {
    var item = items[i] || {};
    var itemId = item.id != null ? item.id : item.productId;
    var qty = Number(item.qty);
    if (!isFinite(qty) || qty <= 0) continue;
    var p = find(products, itemId);
    if (p) {
      p.stock = Number(p.stock || 0) + qty;
    }
  }
};

// Releases held units back to inventory
exports.release = function (products, items) {
  for (var i = 0; i < (items || []).length; i++) {
    var item = items[i] || {};
    var itemId = item.productId != null ? item.productId : item.id;
    var qty = Number(item.qty);
    if (!isFinite(qty) || qty <= 0) continue;
    var p = find(products, itemId);
    if (!p) continue;
    p.reserved = Math.max(0, Number(p.reserved || 0) - qty);
  }
};

exports.summarize = function (products, db) {
  var totalSkus = products.length;
  var outOfStockCount = 0;
  var lowStockCount = 0;
  var totalValuation = 0;

  for (var i = 0; i < products.length; i++) {
    var p = products[i];
    var sellable = getSellableStock(p, db);
    var reorder = p.reorderLevel || config.inventory.defaultReorderLevel;

    totalValuation += Number(p.stock || 0) * Number(p.price || 0);
    if (sellable === 0) {
      outOfStockCount++;
    } else if (sellable <= reorder) {
      lowStockCount++;
    }
  }

  return {
    totalSkus: totalSkus,
    outOfStockCount: outOfStockCount,
    lowStockCount: lowStockCount,
    totalValuation: Math.round(totalValuation * 100) / 100
  };
};

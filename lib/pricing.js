var tax = require('./tax');
var coupons = require('./coupons');
var inventory = require('./inventory');

exports.resolveItems = function (products, rawItems, requireNonEmpty) {
  if (!Array.isArray(rawItems)) {
    return { error: 'Items must be an array' };
  }
  if (!rawItems.length) {
    if (requireNonEmpty) {
      return { error: 'Pick at least one item to place an order' };
    }
    return { items: [] };
  }

  var items = [];
  for (var i = 0; i < rawItems.length; i++) {
    var raw = rawItems[i];
    var product = raw && inventory.find(products, raw.id != null ? raw.id : raw.productId);
    if (!product) {
      return { error: 'Unknown product ID ' + (raw && raw.id) };
    }

    var qty = raw.qty;
    if (typeof qty === 'string' && /^\d+$/.test(qty.trim())) {
      qty = Number(qty.trim());
    }
    if (!Number.isSafeInteger(qty) || qty <= 0) {
      return { error: 'Quantity must be a positive whole number for ' + product.name };
    }

    items.push({
      id: product.id,
      sku: product.sku || ('SKU-' + product.id),
      name: product.name,
      hsn: product.hsn || '',
      gstRate: tax.getSlabPercent(product),
      price: product.price,
      qty: qty
    });
  }

  return { items: items };
};

function round2(n) {
  return Math.round((Number(n) + 1e-9) * 100) / 100;
}

exports.round2 = round2;

function allocateLineDiscounts(lineGrosses, totalDiscount) {
  var n = lineGrosses.length;
  var allocations = [];
  for (var k = 0; k < n; k++) allocations.push(0);
  if (!n || totalDiscount <= 0) return allocations;

  var grossTotal = 0;
  var maxPaise = [];
  for (var i = 0; i < n; i++) {
    grossTotal += lineGrosses[i];
    maxPaise.push(Math.round(lineGrosses[i] * 100));
  }
  if (grossTotal <= 0) return allocations;

  var totalDiscPaise = Math.min(Math.round(totalDiscount * 100), Math.round(grossTotal * 100));
  var exactShares = [];
  var basePaise = [];
  var allocatedPaise = 0;

  for (var j = 0; j < n; j++) {
    var exact = (lineGrosses[j] * totalDiscPaise) / grossTotal;
    var floored = Math.min(maxPaise[j], Math.floor(exact + 1e-9));
    exactShares.push(exact);
    basePaise.push(floored);
    allocatedPaise += floored;
  }

  var remainder = totalDiscPaise - allocatedPaise;
  while (remainder > 0) {
    var bestIdx = -1;
    var bestFrac = -1;
    for (var m = 0; m < n; m++) {
      if (basePaise[m] >= maxPaise[m]) continue;
      var frac = exactShares[m] - basePaise[m];
      if (frac > bestFrac) {
        bestFrac = frac;
        bestIdx = m;
      }
    }
    if (bestIdx === -1) break;
    basePaise[bestIdx] += 1;
    remainder -= 1;
  }

  for (var r = 0; r < n; r++) {
    allocations[r] = basePaise[r] / 100;
  }
  return allocations;
}

exports.allocateLineDiscounts = allocateLineDiscounts;

exports.subtotal = function (items) {
  var s = 0;
  for (var i = 0; i < items.length; i++) {
    s += round2(Number(items[i].price) * Number(items[i].qty));
  }
  return round2(s);
};

exports.discount = function (subtotal, code) {
  return coupons.calculateDiscount(subtotal, code);
};

// Updated Jul 2021 (Vikram):
// 1. Apportion cart-level coupon discount across line items proportionally
// 2. Apply item-specific HSN GST slab (5%, 12%, 18%) on post-discount taxable value
exports.computeTotals = function (items, code) {
  var sub = exports.subtotal(items);
  var disc = exports.discount(sub, code);

  var lineGrosses = [];
  for (var g = 0; g < items.length; g++) {
    lineGrosses.push(round2(Number(items[g].price) * Number(items[g].qty)));
  }
  var lineDiscounts = allocateLineDiscounts(lineGrosses, disc);

  var totalTax = 0;
  var lineBreakdowns = [];

  for (var i = 0; i < items.length; i++) {
    var it = items[i];
    var lineGross = lineGrosses[i];
    var lineDiscount = lineDiscounts[i];
    var lineTaxable = round2(lineGross - lineDiscount);
    var rate = tax.getRateForItem(it);
    var lineTax = round2(lineTaxable * rate);

    totalTax = round2(totalTax + lineTax);
    lineBreakdowns.push({
      id: it.id,
      name: it.name,
      hsn: it.hsn || '',
      gstPercent: tax.getSlabPercent(it),
      gross: lineGross,
      discount: lineDiscount,
      taxable: lineTaxable,
      tax: lineTax,
      net: round2(lineTaxable + lineTax)
    });
  }

  var taxable = round2(sub - disc);
  var split = tax.splitCgstSgst(totalTax);

  return {
    subtotal: round2(sub),
    discount: round2(disc),
    taxable: taxable,
    tax: round2(totalTax),
    cgst: split.cgst,
    sgst: split.sgst,
    total: round2(taxable + totalTax),
    lines: lineBreakdowns
  };
};

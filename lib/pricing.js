var tax = require('./tax');
var coupons = require('./coupons');

function round2(n) {
  return Math.round((Number(n) + 1e-9) * 100) / 100;
}

exports.round2 = round2;

exports.subtotal = function (items) {
  var s = 0;
  for (var i = 0; i < items.length; i++) {
    s += Number(items[i].price) * Number(items[i].qty);
  }
  return round2(s);
};

exports.discount = function (subtotal, code) {
  return coupons.calculateDiscount(subtotal, code);
};

function allocateDiscount(grossAmounts, discount) {
  var remaining = Math.round(discount * 100);
  var weights = grossAmounts.map(function (gross) { return Math.round(gross * 100); });
  var total = weights.reduce(function (sum, weight) { return sum + weight; }, 0);
  if (!total || !remaining) return weights.map(function () { return 0; });
  var shares = weights.map(function (weight, index) {
    var numerator = BigInt(weight) * BigInt(remaining);
    return { index: index, paise: Number(numerator / BigInt(total)), remainder: numerator % BigInt(total) };
  });
  var ranked = shares.slice().sort(function (a, b) {
    if (a.remainder === b.remainder) return a.index - b.index;
    return a.remainder > b.remainder ? -1 : 1;
  });
  remaining -= shares.reduce(function (sum, share) { return sum + share.paise; }, 0);
  for (var i = 0; i < remaining; i++) ranked[i].paise++;
  return shares.map(function (share) { return share.paise / 100; });
}

exports.computeTotals = function (items, code, options) {
  var legacy = options && options.legacyAllocation;
  var grossAmounts = items.map(function (item) { return round2(Number(item.price) * Number(item.qty)); });
  var sub = legacy ? exports.subtotal(items) : round2(grossAmounts.reduce(function (sum, gross) { return sum + gross; }, 0));
  var disc = exports.discount(sub, code);
  var discountRatio = sub > 0 ? disc / sub : 0;
  var discounts = legacy ? null : allocateDiscount(grossAmounts, disc);

  var totalTax = 0;
  var lineBreakdowns = [];

  for (var i = 0; i < items.length; i++) {
    var it = items[i];
    var lineGross = grossAmounts[i];
    var lineDiscount = legacy ? round2(lineGross * discountRatio) : discounts[i];
    var lineTaxable = round2(lineGross - lineDiscount);
    var rate = tax.getRateForItem(it);
    var lineTax = round2(lineTaxable * rate);

    totalTax = round2(totalTax + lineTax);
    lineBreakdowns.push({
      id: it.id,
      name: it.name,
      hsn: it.hsn || '',
      gstPercent: Math.round(rate * 100),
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

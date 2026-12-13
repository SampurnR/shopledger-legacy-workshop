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

// Updated Jul 2021 (Vikram):
// 1. Apportion cart-level coupon discount across line items proportionally
// 2. Apply item-specific HSN GST slab (5%, 12%, 18%) on post-discount taxable value
exports.computeTotals = function (items, code) {
  var sub = exports.subtotal(items);
  var disc = exports.discount(sub, code);
  var lineGrosses = [];
  var grossCentsTotal = 0;
  var discountCents = Math.round(disc * 100);
  var discountAllocations = [];
  var totalTax = 0;
  var lineBreakdowns = [];

  for (var i = 0; i < items.length; i++) {
    var it = items[i];
    var lineGross = round2(Number(it.price) * Number(it.qty));
    var grossCents = Math.round(lineGross * 100);
    lineGrosses.push(grossCents);
    grossCentsTotal += grossCents;
  }

  discountCents = Math.min(discountCents, grossCentsTotal);
  var allocatedDiscountCents = 0;
  for (var g = 0; g < lineGrosses.length; g++) {
    var exactCents = grossCentsTotal > 0 ? discountCents * lineGrosses[g] / grossCentsTotal : 0;
    var cents = Math.floor(exactCents);
    discountAllocations.push({ cents: cents, remainder: exactCents - cents, index: g });
    allocatedDiscountCents += cents;
  }

  discountAllocations.sort(function (a, b) {
    return b.remainder - a.remainder || a.index - b.index;
  });
  for (var remainderCents = discountCents - allocatedDiscountCents, r = 0; remainderCents > 0; r++, remainderCents--) {
    discountAllocations[r % discountAllocations.length].cents++;
  }
  discountAllocations.sort(function (a, b) { return a.index - b.index; });

  for (var j = 0; j < items.length; j++) {
    var it = items[j];
    var lineGross = lineGrosses[j] / 100;
    var lineDiscount = discountAllocations[j].cents / 100;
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
